# Composição de Vídeo Longo com NVENC & Overlays Cacheados

## Overlays PNG Pré-Renderizados
O comando `node scripts/cami_edit_cli.js warmup` mantém em cache:
- `.cache/cami-edit/overlays/overlay_base.png`
- `.cache/cami-edit/overlays/overlay_chamada_top.png`

Reutilize esses PNGs diretamente no pipeline FFmpeg (`h264_nvenc`, preset `p4`, `cq 20`, `yuv420p`, `aac 192k`) em vez de re-renderizar quadros estáticos pelo Remotion.

## Regras Visuais e Sonoras (Resumo)
- **Abertura:** `camera_chamada` -> corte no timecode informado -> `intro/intro_youtube_claro_1920x1080.mp4` (padrão Light) ou `escuro` + `intro/trilha_youtube.wav` (`volume 0.55`).
- **Conteúdo Principal:** `tela` full-screen 16:9 + `camera` PiP arredondado sem cobrir código/UI + `lofi_bgm.wav` (`volume 0.07`).
- **Thumbnail (`thumb.png`):** `1280x720`, baseada em `exemplos/thumb1.jpg` e `thumb2.jpg`, sem rostos sintéticos por IA.
- **Short (`short_01.mp4`):** `1080x1920`, combinando `tela` + `camera_chamada` + `intro_shorts_*.mp4` no final.
