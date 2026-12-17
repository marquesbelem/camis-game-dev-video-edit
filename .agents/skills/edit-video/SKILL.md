---
name: edit-video
description: Executa o fluxo "edit" (vídeo longo 16:9 + thumb.png + short_01.mp4 + copy_youtube.md) com Progressive Disclosure, presets pré-compilados (.agents/video-presets/) e caches de áudio/overlays/bundle (.cache/cami-edit/).
---

# 🎬 Comando `edit` — Vídeo Longo YouTube (Token-Optimized)

## Regras de Ouro de Economia de Tokens
1. **NUNCA** leia `README.md`, `src/*.tsx` completos ou todas as referências de `cami-brand-identity` durante uma edição padrão — os tokens da marca e assets fixos estão em `.agents/video-presets/channel-preset.json`.
2. Carregue `references/long-video-nvenc.md` **somente** após coletar as entradas e tratar o áudio.

---

## Fluxo em 4 Etapas

### 1. Inspecionar e Coletar as 4 Entradas
```powershell
node scripts/cami_edit_cli.js inspect
```
Solicite ao usuário:
1. Identificador da pasta em `gravações/<pasta>`
2. Tema e assunto principal do vídeo
3. Minuto/segundo de corte da `camera_chamada` para inserir a vinheta `intro/intro_youtube_*.mp4`
4. Cortes ou destaques adicionais na gravação

### 2. Tratar Áudio das Câmeras (Com Cache)
```powershell
python .agents/skills/tratar-audio-video/scripts/tratar_audio.py --dir "gravações/<pasta>" --json
```

### 3. Compor Vídeo Longo, Thumbnail e Short
Leia `references/long-video-nvenc.md` para reutilizar os overlays cacheados em `.cache/cami-edit/overlays/` (`OverlayBase`, `OverlayChamadaTop`) e o preset `production_long_nvenc` de `.agents/video-presets/render-presets.json`.

### 4. Gerar SEO
```powershell
node scripts/cami_edit_cli.js init-seo --mode long_video --folder "<pasta>" --title "<Tema>"
```
Consulte `.agents/video-presets/seo-templates.md` e complete `edição/<pasta>/copy_youtube.md`.
