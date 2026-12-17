#!/usr/bin/env node
/**
 * render_demo_shorts.js
 * Wrapper compatível com CLI legada que delega para o motor cacheado em scripts/cami_edit_cli.js
 * (usando .cache/cami-edit/remotion-bundle + HTTP Range efêmero, sem copiar vídeos para public/).
 */

const path = require('path');
const { spawnSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const CLI_PATH = path.join(REPO_ROOT, 'scripts', 'cami_edit_cli.js');

function runCli(subcmd, args) {
  const res = spawnSync(process.execPath, [CLI_PATH, subcmd, ...args], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(
      'Uso: node .agents/skills/edit-demo-short/scripts/render_demo_shorts.js --folder <pasta> --title "<Título>" [--description "<Desc>"] [--only <CompId>] [--frames <a-b>] [--preset production_short|draft_short]',
    );
    process.exit(0);
  }

  const prepareArgs = [];
  const renderArgs = [];

  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--only' || tok === '--frames' || tok === '--preset') {
      renderArgs.push(tok, argv[++i]);
    } else if (tok === '--folder') {
      const val = argv[++i];
      prepareArgs.push(tok, val);
      renderArgs.push(tok, val);
    } else if (tok === '--force') {
      prepareArgs.push(tok);
      renderArgs.push(tok);
    } else {
      prepareArgs.push(tok);
    }
  }

  runCli('prepare-demo-short', prepareArgs);
  runCli('render-demo-short', renderArgs);
}

main();
