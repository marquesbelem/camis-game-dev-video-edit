# Customização Visual & Troubleshooting (`edit demo_short`)

Carregue este arquivo **somente** se o usuário solicitar alterações visuais no layout dos Shorts ou se houver erro de renderização.

## Arquivos Remotion dos 3 Shorts
- `src/demo-short/theme.ts`: tokens de cor Light/Dark e paletas (`neon-blue`, `crimson-rose`, `solar-orange`).
- `src/demo-short/BrandShell.tsx`: `BrandHeader`, `BrandFooter`, `XpProgressBar`, `ShortWithOutro` (`72 frames` = `2.4s`) e `resolveMediaSrc`.
- `src/demo-short/DynamicCaptions.tsx`: `createTikTokStyleCaptions` (`combineTokensWithinMilliseconds: 1300`).
- `src/demo-short/ChamadaShort.tsx`, `src/demo-short/DemoShort.tsx`, `src/demo-short/ChamadaDemoShort.tsx`.

## Regras de Invalidação de Cache
- Qualquer edição em `src/` invalida automaticamente `.cache/cami-edit/remotion-bundle/` na próxima chamada de `render-demo-short` ou `warmup`.
- Para forçar reprocessamento manual: passe `--force` em `tratar_audio.py`, `transcrever_legenda.py`, `prepare-demo-short` ou `warmup`.
- Para testes rápidos em baixa resolução: `node scripts/cami_edit_cli.js render-demo-short --folder "<pasta>" --preset draft_short`.
