#!/usr/bin/env python3
"""
transcrever_legenda.py
Skill: edit-demo-short

Transcreve a fala de um vídeo de chamada usando Faster-Whisper local (GPU CUDA com
fallback automático para CPU int8) e gera um arquivo JSON no formato Caption[] do
@remotion/captions com timestamps palavra por palavra, cache de fingerprint e
glossário/substituições automáticas de .agents/video-presets/channel-preset.json.
"""

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]
PRESET_PATH = REPO_ROOT / ".agents" / "video-presets" / "channel-preset.json"
TRANSCRIPTIONS_CACHE_DIR = REPO_ROOT / ".cache" / "cami-edit" / "transcriptions"


def load_channel_preset() -> dict:
    if PRESET_PATH.exists():
        try:
            return json.loads(PRESET_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def compute_cache_key(input_path: Path, model_size: str, language: str) -> str:
    st = input_path.stat()
    raw = f"{input_path.resolve()}|{st.st_size}|{st.st_mtime_ns}|{model_size}|{language}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()


def apply_whisper_replacements(captions: list[dict], replacements: dict[str, str]) -> list[dict]:
    if not captions or not replacements:
        return captions

    # Ordena do maior para o menor para priorizar expressões compostas antes de palavras soltas
    sorted_pairs = sorted(replacements.items(), key=lambda kv: len(kv[0]), reverse=True)

    # Aplica substituições multi-token preservando timestamps
    i = 0
    while i < len(captions):
        replaced_multi = False
        for src_phrase, dst_phrase in sorted_pairs:
            src_words = src_phrase.strip().split()
            if len(src_words) > 1 and i + len(src_words) <= len(captions):
                window_words = [captions[i + k]["text"].strip().lower() for k in range(len(src_words))]
                if window_words == [w.lower() for w in src_words]:
                    dst_words = dst_phrase.strip().split()
                    if len(dst_words) == len(src_words):
                        for k, new_w in enumerate(dst_words):
                            prefix = "" if (i + k) == 0 else " "
                            captions[i + k]["text"] = prefix + new_w
                    else:
                        # Junta tudo no primeiro token e remove texto dos extras mantendo timing
                        prefix = "" if i == 0 else " "
                        captions[i]["text"] = prefix + dst_phrase.strip()
                        captions[i]["endMs"] = captions[i + len(src_words) - 1]["endMs"]
                        captions[i]["timestampMs"] = (captions[i]["startMs"] + captions[i]["endMs"]) // 2
                        del captions[i + 1 : i + len(src_words)]
                    replaced_multi = True
                    break
        if replaced_multi:
            i += 1
            continue

        # Substituição single-token mantendo pontuação adjacente
        raw_tok = captions[i]["text"].strip()
        for src_phrase, dst_phrase in sorted_pairs:
            if " " in src_phrase.strip():
                continue
            pattern = re.compile(rf"^([^\w]*){re.escape(src_phrase.strip())}([^\w]*)$", re.IGNORECASE)
            m = pattern.match(raw_tok)
            if m:
                prefix = "" if i == 0 else " "
                captions[i]["text"] = f"{prefix}{m.group(1)}{dst_phrase}{m.group(2)}"
                break
        i += 1

    # Garante invariante de espaço inicial (0 sem espaço, >0 com espaço)
    for idx, cap in enumerate(captions):
        clean = cap["text"].strip()
        cap["text"] = clean if idx == 0 else f" {clean}"

    return captions


def build_indexed_transcript(captions: list[dict]) -> str:
    return " ".join(f"[{idx}] {c['text'].strip()}" for idx, c in enumerate(captions))


def ensure_faster_whisper():
    """Garante que faster_whisper esteja instalado; instala automaticamente se faltar."""
    try:
        import faster_whisper  # noqa: F401
        return
    except ImportError:
        pass

    print("[transcrever-legenda] faster-whisper não encontrado. Instalando via pip...", file=sys.stderr)
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "faster-whisper"])
        return
    except subprocess.CalledProcessError:
        pass

    if sys.version_info >= (3, 12):
        for candidate in (["py", "-3.11"], ["py", "-3.10"], ["py", "-3.9"]):
            try:
                res = subprocess.run([*candidate, "-c", "import sys"], capture_output=True)
                if res.returncode == 0:
                    run_res = subprocess.run([*candidate, __file__, *sys.argv[1:]])
                    sys.exit(run_res.returncode)
            except Exception:
                continue

    raise RuntimeError("Não foi possível instalar ou importar faster-whisper.")


def ensure_ffmpeg() -> str:
    """Localiza o binário do FFmpeg no sistema, imageio_ffmpeg ou node_modules/ffmpeg-static."""
    ffmpeg_on_path = shutil.which("ffmpeg")
    if ffmpeg_on_path:
        return ffmpeg_on_path

    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        pass

    workspace_ffmpeg = REPO_ROOT / "node_modules" / "ffmpeg-static" / "ffmpeg.exe"
    if workspace_ffmpeg.exists():
        return str(workspace_ffmpeg)

    subprocess.check_call([sys.executable, "-m", "pip", "install", "imageio-ffmpeg"])
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def extract_audio_wav(ffmpeg_path: str, input_video: Path, wav_path: Path) -> None:
    cmd = [
        ffmpeg_path,
        "-y",
        "-i",
        str(input_video),
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        str(wav_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"Falha ao extrair áudio com FFmpeg:\n{res.stderr}")


def run_transcription(
    wav_path: Path,
    model_size: str,
    language: str,
    initial_prompt: str | None,
    quiet: bool = False,
):
    from faster_whisper import WhisperModel

    attempts = [
        ("cuda", "int8_float16"),
        ("cuda", "float16"),
        ("cpu", "int8"),
    ]

    last_error = None
    for device, compute_type in attempts:
        try:
            if not quiet:
                print(
                    f"[transcrever-legenda] Carregando '{model_size}' ({device}/{compute_type})...",
                    file=sys.stderr,
                )
            model = WhisperModel(model_size, device=device, compute_type=compute_type)
            segments, info = model.transcribe(
                str(wav_path),
                language=language,
                word_timestamps=True,
                vad_filter=True,
                initial_prompt=initial_prompt,
            )
            materialized_segments = list(segments)
            if not quiet:
                print(
                    f"[transcrever-legenda] Transcrição concluída em {device.upper()} "
                    f"(idioma={info.language}, prob={info.language_probability:.2f}).",
                    file=sys.stderr,
                )
            return materialized_segments
        except Exception as exc:
            last_error = exc
            if not quiet:
                print(f"[transcrever-legenda] Fallback de {device}/{compute_type}: {exc}", file=sys.stderr)

    raise RuntimeError(f"Todos os backends de transcrição falharam. Último erro: {last_error}")


def segments_to_remotion_captions(segments) -> list[dict]:
    captions: list[dict] = []
    for seg in segments:
        words = getattr(seg, "words", None) or []
        if not words:
            text_clean = (seg.text or "").strip()
            if not text_clean:
                continue
            start_ms = int(round(seg.start * 1000))
            end_ms = int(round(max(seg.end, seg.start + 0.1) * 1000))
            captions.append(
                {
                    "text": text_clean if not captions else f" {text_clean}",
                    "startMs": start_ms,
                    "endMs": end_ms,
                    "timestampMs": (start_ms + end_ms) // 2,
                    "confidence": None,
                }
            )
            continue

        for w in words:
            token = (w.word or "").strip()
            if not token:
                continue
            start_ms = int(round(w.start * 1000))
            end_ms = int(round(max(w.end, w.start + 0.05) * 1000))
            prob = getattr(w, "probability", None)
            captions.append(
                {
                    "text": token if not captions else f" {token}",
                    "startMs": start_ms,
                    "endMs": end_ms,
                    "timestampMs": (start_ms + end_ms) // 2,
                    "confidence": round(float(prob), 4) if prob is not None else None,
                }
            )

    return captions


def main():
    parser = argparse.ArgumentParser(
        description="Transcreve vídeo de chamada com Faster-Whisper local para Caption[] do Remotion."
    )
    parser.add_argument("input_video", help="Caminho do vídeo da chamada (ex.: chamada_tratado.mp4)")
    parser.add_argument(
        "--output",
        required=True,
        help="Caminho do JSON de saída (ex.: edição/projeto_01/captions.json)",
    )
    parser.add_argument("--model", default="medium", help="Tamanho do modelo Faster-Whisper (padrão: medium)")
    parser.add_argument("--language", default="pt", help="Código do idioma (padrão: pt)")
    parser.add_argument(
        "--initial-prompt",
        default="Camis GameDev. Programação, desenvolvimento de jogos e projetos de software.",
        help="Contexto inicial (Título + Descrição) para melhorar grafia de termos técnicos",
    )
    parser.add_argument("--force", action="store_true", help="Ignora cache e retranscreve o vídeo.")
    parser.add_argument("--quiet", action="store_true", help="Suprime logs de progresso.")
    parser.add_argument("--json", action="store_true", help="Imprime saída compacta em JSON.")
    args = parser.parse_args()

    input_path = Path(args.input_video).resolve()
    if not input_path.exists():
        msg = f"Arquivo de entrada não encontrado: {input_path}"
        if args.json:
            print(json.dumps({"status": "error", "error": msg}, ensure_ascii=False))
        else:
            print(f"Erro: {msg}", file=sys.stderr)
        sys.exit(1)

    output_path = Path(args.output).resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    preset = load_channel_preset()
    glossary = preset.get("vocabularyGlossary") or []
    replacements = preset.get("whisperReplacements") or {}

    cache_key = compute_cache_key(input_path, args.model, args.language)
    cache_file = TRANSCRIPTIONS_CACHE_DIR / f"{cache_key}.json"

    # Fast cache check ANTES de importar faster_whisper
    if not args.force and cache_file.exists():
        if output_path.exists() and output_path.stat().st_mtime_ns >= input_path.stat().st_mtime_ns:
            captions = json.loads(output_path.read_text(encoding="utf-8"))
        else:
            captions = json.loads(cache_file.read_text(encoding="utf-8"))
            captions = apply_whisper_replacements(captions, replacements)
            output_path.write_text(json.dumps(captions, indent=2, ensure_ascii=False), encoding="utf-8")

        if args.json:
            print(
                json.dumps(
                    {
                        "status": "ok",
                        "cached": True,
                        "output": str(output_path),
                        "tokenCount": len(captions),
                        "indexedTranscript": build_indexed_transcript(captions),
                    },
                    ensure_ascii=False,
                )
            )
        elif not args.quiet:
            print(f"[transcrever-legenda] Cache hit ({len(captions)} tokens) -> {output_path}")
        return

    full_prompt = args.initial_prompt.strip()
    if glossary:
        full_prompt = f"{full_prompt} Termos: {', '.join(glossary)}."

    ensure_faster_whisper()
    ffmpeg_path = ensure_ffmpeg()

    with tempfile.TemporaryDirectory(prefix="cami_whisper_") as tmp_dir:
        wav_path = Path(tmp_dir) / "audio_16k.wav"
        extract_audio_wav(ffmpeg_path, input_path, wav_path)
        segments = run_transcription(
            wav_path=wav_path,
            model_size=args.model,
            language=args.language,
            initial_prompt=full_prompt,
            quiet=args.quiet or args.json,
        )

    captions = segments_to_remotion_captions(segments)
    captions = apply_whisper_replacements(captions, replacements)

    TRANSCRIPTIONS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file.write_text(json.dumps(captions, indent=2, ensure_ascii=False), encoding="utf-8")
    output_path.write_text(json.dumps(captions, indent=2, ensure_ascii=False), encoding="utf-8")

    if args.json:
        print(
            json.dumps(
                {
                    "status": "ok",
                    "cached": False,
                    "output": str(output_path),
                    "tokenCount": len(captions),
                    "indexedTranscript": build_indexed_transcript(captions),
                },
                ensure_ascii=False,
            )
        )
    elif not args.quiet:
        full_text = "".join(item["text"] for item in captions).strip()
        print(f"[transcrever-legenda] Salvo {len(captions)} tokens em: {output_path}")
        print(f"[transcrever-legenda] Texto completo: {full_text}")


if __name__ == "__main__":
    main()
