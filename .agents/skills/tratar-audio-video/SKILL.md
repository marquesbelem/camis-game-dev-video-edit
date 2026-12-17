---
name: tratar-audio-video
description: Limpa ruídos de fundo, tráfego e chiados da voz em arquivos de vídeo 100% localmente usando FFmpeg e IA DeepFilterNet, nivelando o áudio em -16 LUFS com cache de fingerprint.
---

# Tratar Áudio de Vídeo (`tratar_audio.py`)

Extrai áudio 48kHz, aplica IA DeepFilterNet, nivela em `-16 LUFS` (`loudnorm`) e remuxa sem re-encodar o vídeo (`-c:v copy`), salvando `<nome>_tratado.mp4`.

## Cache Automático e Flags de Economia de Tokens
- **Cache de fingerprint:** `.cache/cami-edit/audio-cache.json` verifica `(caminho, tamanho, mtime, target_lufs)` **antes** de carregar PyTorch/DeepFilterNet. Cache hits retornam em `< 50 ms`.
- `--json`: imprime saída JSON compacta (`{"status":"ok","results":[...]}`).
- `--quiet`: suprime logs de progresso.
- `--force`: ignora o cache e reprocessa.

## Uso Rápido
```powershell
python .agents/skills/tratar-audio-video/scripts/tratar_audio.py "gravações/<pasta>/chamada.mp4" --json
python .agents/skills/tratar-audio-video/scripts/tratar_audio.py --dir "gravações/<pasta>" --json
```
