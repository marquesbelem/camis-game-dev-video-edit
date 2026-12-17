---
name: edit-demo-short
description: Executa o fluxo "edit demo_short" com economia máxima de tokens usando presets pré-compilados (.agents/video-presets/) e cache multi-camada (scripts/cami_edit_cli.js) para gerar chamada_editada.mp4, demo_editada.mp4, chamada_demo_editada.mp4 e copy_youtube.md.
---

# 🎬 Comando `edit demo_short` (Token-Optimized)

## Regras de Ouro de Economia de Tokens
1. **NUNCA** leia `src/*.tsx`, `README.md`, `captions.json` bruto ou skills genéricas (`cami-brand-identity`, `youtube-seo`, `youtube-shorts`) durante uma edição padrão — as regras já estão compiladas em `.agents/video-presets/`.
2. **NUNCA** carregue `references/custom-layouts.md`, exceto se o usuário pedir alteração visual nos componentes.
3. Use exclusivamente os subcomandos JSON compactos de `scripts/cami_edit_cli.js`.

---

## Fluxo em 3 Etapas

### 1. Inspecionar e Coletar Dados
```powershell
node scripts/cami_edit_cli.js inspect
```
Destaque pastas inéditas (`workflowType: "demo_short"`, `status: "pending"`) e solicite em 1 mensagem curta:
- **Pasta** em `gravações/<pasta>`
- **Título** e **Breve descrição** *(opcionais: link do projeto, cortes, `--theme dark`, `--keep-demo-audio`)*

### 2. Preparar Áudio, Legendas e Props (1 chamada)
```powershell
node scripts/cami_edit_cli.js prepare-demo-short --folder "<pasta>" --title "<Título>" --description "<Descrição>"
```
- O comando já aplica cache de DeepFilterNet (`-16 LUFS`), Faster-Whisper + glossário da marca e probes FFmpeg.
- Revise apenas o campo `indexedTranscript` do JSON retornado. Se algum termo técnico precisar de ajuste, corrija sem abrir `captions.json`:
```powershell
node scripts/cami_edit_cli.js patch-captions --folder "<pasta>" --set "12=Next.js" --replace "remocion=Remotion"
```

### 3. Renderizar os 3 Shorts e Gerar SEO
```powershell
node scripts/cami_edit_cli.js render-demo-short --folder "<pasta>"
node scripts/cami_edit_cli.js init-seo --mode demo_short --folder "<pasta>"
```
- Leia `.agents/video-presets/seo-templates.md` apenas se precisar conferir o padrão de preenchimento, e complete `edição/<pasta>/copy_youtube.md` com os 3 pacotes distintos (Pitch, Showcase, Completo).
