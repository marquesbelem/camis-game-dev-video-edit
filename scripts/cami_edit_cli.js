#!/usr/bin/env node
/**
 * scripts/cami_edit_cli.js
 *
 * Motor unificado de economia de tokens, cache multi-camada e renderização silenciosa
 * para os fluxos `edit` e `edit demo_short` da Camis GameDev.
 *
 * Subcomandos:
 *   inspect              Lista gravações, status e caches em JSON compacto
 *   warmup               Pré-aquece public-static, probes, remotion-bundle e overlays PNG
 *   prepare-demo-short   Trata áudio + transcreve + gera props e indexedTranscript
 *   patch-captions       Edita tokens específicos em captions.json preservando timestamps
 *   render-demo-short    Renderiza os 3 Shorts via bundle cacheado + HTTP Range efêmero
 *   init-seo             Gera rascunho estruturado de copy_youtube.md a partir dos presets
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { execFileSync, spawn, spawnSync } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

const REPO_ROOT = path.resolve(__dirname, '..');
const REMOTION_CLI_JS = path.join(REPO_ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
const CACHE_ROOT = path.join(REPO_ROOT, '.cache', 'cami-edit');
const PROBES_CACHE_PATH = path.join(CACHE_ROOT, 'probes.json');
const PUBLIC_STATIC_DIR = path.join(CACHE_ROOT, 'public-static');
const BUNDLE_DIR = path.join(CACHE_ROOT, 'remotion-bundle');
const BUNDLE_META_PATH = path.join(CACHE_ROOT, 'bundle-meta.json');
const OVERLAYS_DIR = path.join(CACHE_ROOT, 'overlays');
const OVERLAYS_META_PATH = path.join(CACHE_ROOT, 'overlays-meta.json');
const TRIMS_DIR = path.join(CACHE_ROOT, 'trims');

const CHANNEL_PRESET_PATH = path.join(REPO_ROOT, '.agents', 'video-presets', 'channel-preset.json');
const RENDER_PRESETS_PATH = path.join(REPO_ROOT, '.agents', 'video-presets', 'render-presets.json');
const TRATAR_AUDIO_PY = path.join(REPO_ROOT, '.agents', 'skills', 'tratar-audio-video', 'scripts', 'tratar_audio.py');
const TRANSCREVER_PY = path.join(REPO_ROOT, '.agents', 'skills', 'edit-demo-short', 'scripts', 'transcrever_legenda.py');

const VIDEO_EXTS = ['.mp4', '.mov', '.mkv', '.webm', '.m4v'];

const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.m4v': 'video/x-m4v',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
};

function readJsonSafe(filePath, fallback = {}) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function loadChannelPreset() {
  return readJsonSafe(CHANNEL_PRESET_PATH, {});
}

function loadRenderPresets() {
  return readJsonSafe(RENDER_PRESETS_PATH, {});
}

function parseFlags(argv) {
  const flags = { _: [], multi: {} };
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (!tok.startsWith('--')) {
      flags._.push(tok);
      continue;
    }
    const key = tok.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      flags[key] = true;
    } else {
      i += 1;
      if (flags[key] === undefined) {
        flags[key] = next;
      } else {
        if (!flags.multi[key]) flags.multi[key] = [flags[key]];
        flags.multi[key].push(next);
        flags[key] = next;
      }
    }
  }
  return flags;
}

function getMultiFlag(flags, key) {
  if (flags.multi[key]) return flags.multi[key];
  if (typeof flags[key] === 'string') return [flags[key]];
  return [];
}

function syncFileIfChanged(src, dest) {
  if (!fs.existsSync(src)) return false;
  const st = fs.statSync(src);
  if (fs.existsSync(dest)) {
    const dt = fs.statSync(dest);
    if (dt.size === st.size && Math.abs(dt.mtimeMs - st.mtimeMs) < 50) {
      return false;
    }
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  try {
    fs.utimesSync(dest, st.atime, st.mtime);
  } catch {
    // ignore utimes error on restricted filesystems
  }
  return true;
}

function syncDirIncremental(srcDir, destDir, extsFilter = null) {
  if (!fs.existsSync(srcDir)) return 0;
  let copied = 0;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, entry.name);
    const d = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copied += syncDirIncremental(s, d, extsFilter);
    } else if (
      (!extsFilter || extsFilter.includes(path.extname(entry.name).toLowerCase())) &&
      syncFileIfChanged(s, d)
    ) {
      copied += 1;
    }
  }
  return copied;
}

function ensurePublicStatic() {
  let copied = 0;
  copied += syncDirIncremental(path.join(REPO_ROOT, 'intro'), path.join(PUBLIC_STATIC_DIR, 'intro'));

  const brandRoot = path.join(REPO_ROOT, '.agents', 'plugins', 'cami-brand-identity', 'assets');
  copied += syncDirIncremental(
    path.join(brandRoot, 'LOGOTIPO', 'RGB (USO PARA WEB)', 'SEM FUNDO'),
    path.join(PUBLIC_STATIC_DIR, 'brand-assets', 'logo'),
    ['.png'],
  );
  copied += syncDirIncremental(
    path.join(brandRoot, 'SÍMBOLOS'),
    path.join(PUBLIC_STATIC_DIR, 'brand-assets', 'simbolos'),
    ['.png'],
  );

  // Fallback caso já exista em public/audio ou gera lofi_bgm.wav se faltar
  const audioSrcDir = path.join(REPO_ROOT, 'public', 'audio');
  const audioDestDir = path.join(PUBLIC_STATIC_DIR, 'audio');
  fs.mkdirSync(audioDestDir, { recursive: true });
  const lofiPublic = path.join(audioSrcDir, 'lofi_bgm.wav');
  const lofiGen = path.join(audioSrcDir, 'generate_lofi.js');
  if (!fs.existsSync(lofiPublic) && fs.existsSync(lofiGen)) {
    execFileSync(process.execPath, [lofiGen], { cwd: audioSrcDir, stdio: 'ignore' });
  }
  for (const audioFile of ['lofi_bgm.wav', 'whoosh.wav']) {
    if (syncFileIfChanged(path.join(audioSrcDir, audioFile), path.join(audioDestDir, audioFile))) {
      copied += 1;
    }
  }

  return { dir: PUBLIC_STATIC_DIR, filesCopied: copied };
}

function probeVideoRaw(filePath) {
  const res = spawnSync(ffmpegPath, ['-i', filePath], { encoding: 'utf8' });
  const stderr = res.stderr || '';

  const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  let durationSec = 15;
  if (durMatch) {
    durationSec =
      Number(durMatch[1]) * 3600 +
      Number(durMatch[2]) * 60 +
      Number(durMatch[3]);
  }

  const videoLineMatch = stderr.match(/Stream #.*Video:.*?,\s*(\d+)x(\d+)/);
  let width = 1080;
  let height = 1920;
  if (videoLineMatch) {
    width = Number(videoLineMatch[1]);
    height = Number(videoLineMatch[2]);
  }

  const rotMatch = stderr.match(/displaymatrix:\s*rotation of\s*(-?\d+(?:\.\d+)?)\s*degrees/i);
  const rotation = rotMatch ? Math.round(Math.abs(Number(rotMatch[1]))) : 0;
  if (rotation === 90 || rotation === 270) {
    const tmp = width;
    width = height;
    height = tmp;
  }

  return {
    durationSec: Number(durationSec.toFixed(3)),
    width,
    height,
    rotation,
    aspectRatio: Number((width / height).toFixed(4)),
  };
}

function probeVideoCached(filePath, probesCache) {
  const abs = path.resolve(filePath);
  const rel = path.relative(REPO_ROOT, abs).replace(/\\/g, '/');
  const st = fs.statSync(abs);
  const cached = probesCache[rel];
  if (cached && cached.size === st.size && cached.mtimeMs === Math.floor(st.mtimeMs)) {
    return { ...cached.meta, cached: true };
  }
  const meta = probeVideoRaw(abs);
  probesCache[rel] = {
    size: st.size,
    mtimeMs: Math.floor(st.mtimeMs),
    meta,
  };
  return { ...meta, cached: false };
}

function collectFilesRecursive(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursive(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function computeSourceHash(extraFiles = []) {
  const hash = crypto.createHash('sha256');
  const files = [
    ...collectFilesRecursive(path.join(REPO_ROOT, 'src')).sort(),
    path.join(REPO_ROOT, 'package.json'),
    path.join(REPO_ROOT, 'remotion.config.ts'),
    ...extraFiles,
  ].filter((f) => fs.existsSync(f));

  for (const f of files) {
    hash.update(path.relative(REPO_ROOT, f).replace(/\\/g, '/'));
    hash.update(fs.readFileSync(f));
  }
  return hash.digest('hex');
}

function ensureRemotionBundle(force = false) {
  ensurePublicStatic();
  const sourceHash = computeSourceHash();
  const meta = readJsonSafe(BUNDLE_META_PATH, null);
  const indexHtml = path.join(BUNDLE_DIR, 'index.html');

  if (!force && meta && meta.sourceHash === sourceHash && fs.existsSync(indexHtml)) {
    return { bundleDir: BUNDLE_DIR, sourceHash, cached: true };
  }

  fs.mkdirSync(BUNDLE_DIR, { recursive: true });
  const res = spawnSync(
    process.execPath,
    [
      REMOTION_CLI_JS,
      'bundle',
      'src/index.ts',
      '--out-dir',
      BUNDLE_DIR,
      '--public-dir',
      PUBLIC_STATIC_DIR,
      '--bundle-cache',
      '--quiet',
    ],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    },
  );

  if (res.status !== 0) {
    throw new Error(`Falha ao gerar bundle do Remotion:\n${res.stderr || res.stdout}`);
  }

  writeJsonSafe(BUNDLE_META_PATH, {
    sourceHash,
    bundledAt: new Date().toISOString(),
  });

  return { bundleDir: BUNDLE_DIR, sourceHash, cached: false };
}

function ensureCachedOverlays(bundleDir, force = false) {
  const overlayFile = path.join(REPO_ROOT, 'src', 'OverlayStill.tsx');
  if (!fs.existsSync(overlayFile)) {
    return { cached: true, files: [] };
  }

  const hash = crypto.createHash('sha256').update(fs.readFileSync(overlayFile)).digest('hex');
  const meta = readJsonSafe(OVERLAYS_META_PATH, null);
  const targets = [
    { id: 'OverlayBase', file: path.join(OVERLAYS_DIR, 'overlay_base.png') },
    { id: 'OverlayChamadaTop', file: path.join(OVERLAYS_DIR, 'overlay_chamada_top.png') },
  ];

  if (!force && meta && meta.overlayHash === hash && targets.every((t) => fs.existsSync(t.file))) {
    return { cached: true, files: targets.map((t) => path.relative(REPO_ROOT, t.file).replace(/\\/g, '/')) };
  }

  fs.mkdirSync(OVERLAYS_DIR, { recursive: true });
  for (const target of targets) {
    const res = spawnSync(
      process.execPath,
      [REMOTION_CLI_JS, 'still', bundleDir, target.id, target.file, '--image-format=png', '--log=error'],
      {
        cwd: REPO_ROOT,
        encoding: 'utf8',
      },
    );
    if (res.status !== 0) {
      throw new Error(`Falha ao gerar overlay ${target.id}:\n${res.stderr || res.stdout}`);
    }
  }

  writeJsonSafe(OVERLAYS_META_PATH, { overlayHash: hash, generatedAt: new Date().toISOString() });
  return { cached: false, files: targets.map((t) => path.relative(REPO_ROOT, t.file).replace(/\\/g, '/')) };
}

function startEphemeralMediaServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      req.on('error', () => {});
      res.on('error', () => {});

      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          'Access-Control-Allow-Headers': '*',
        });
        return res.end();
      }

      const decodedUrl = decodeURIComponent((req.url || '/').split('?')[0]);
      const relPath = decodedUrl.replace(/^\/+/, '');
      const safePath = path.normalize(path.join(REPO_ROOT, relPath));

      if (!safePath.startsWith(REPO_ROOT) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
        return res.end('Not Found');
      }

      const stat = fs.statSync(safePath);
      const fileSize = stat.size;
      const ext = path.extname(safePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      if (req.method === 'HEAD') {
        res.writeHead(200, {
          'Content-Length': fileSize,
          'Content-Type': contentType,
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
          'Access-Control-Allow-Headers': '*',
        });
        return res.end();
      }

      const range = req.headers.range;

      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        if (start >= fileSize || end >= fileSize || Number.isNaN(start)) {
          res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
          return res.end();
        }
        const chunkSize = end - start + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': contentType,
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
          'Access-Control-Allow-Headers': '*',
        });
        const stream = fs.createReadStream(safePath, { start, end });
        req.on('close', () => stream.destroy());
        res.on('close', () => stream.destroy());
        stream.on('error', () => res.end());
        stream.pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Length': fileSize,
          'Content-Type': contentType,
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
          'Access-Control-Allow-Headers': '*',
        });
        const stream = fs.createReadStream(safePath);
        req.on('close', () => stream.destroy());
        res.on('close', () => stream.destroy());
        stream.on('error', () => res.end());
        stream.pipe(res);
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function toMediaUrl(port, absPath) {
  const rel = path.relative(REPO_ROOT, path.resolve(absPath)).replace(/\\/g, '/');
  const encoded = rel.split('/').map(encodeURIComponent).join('/');
  return `http://127.0.0.1:${port}/${encoded}`;
}

function findMediaFile(dir, baseNames) {
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir);
  for (const base of baseNames) {
    for (const ext of VIDEO_EXTS) {
      const target = `${base}${ext}`.toLowerCase();
      const match = files.find((f) => f.toLowerCase() === target);
      if (match) return path.join(dir, match);
    }
  }
  return null;
}

function inferPalette(title, description, preset) {
  const haystack = `${title || ''} ${description || ''}`.toLowerCase();
  const palettes = preset.palettes || {};
  for (const id of ['crimson-rose', 'solar-orange', 'neon-blue']) {
    const kws = palettes[id]?.keywords || [];
    if (kws.some((kw) => haystack.includes(kw.toLowerCase()))) {
      return id;
    }
  }
  return 'neon-blue';
}

function applyCachedTrim(srcPath, folder, name, trimSpec) {
  if (!trimSpec) return { path: srcPath, cached: true };
  const st = fs.statSync(srcPath);
  const hash = crypto
    .createHash('sha1')
    .update(`${srcPath}|${st.size}|${st.mtimeMs}|${trimSpec}`)
    .digest('hex')
    .slice(0, 12);
  const dest = path.join(TRIMS_DIR, folder, `${name}_${hash}.mp4`);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    return { path: dest, cached: true };
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const [start, end] = trimSpec.split(',').map((s) => s.trim());
  const ffArgs = ['-y'];
  if (start) ffArgs.push('-ss', start);
  ffArgs.push('-i', srcPath);
  if (end) ffArgs.push('-to', end);
  ffArgs.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', dest);
  execFileSync(ffmpegPath, ffArgs, { stdio: 'ignore' });
  return { path: dest, cached: false };
}

function cmdInspect() {
  const probesCache = readJsonSafe(PROBES_CACHE_PATH, {});
  const recordingsRoot = path.join(REPO_ROOT, 'gravações');
  const editsRoot = path.join(REPO_ROOT, 'edição');
  const folders = [];

  if (fs.existsSync(recordingsRoot)) {
    for (const entry of fs.readdirSync(recordingsRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const folderName = entry.name;
      const recDir = path.join(recordingsRoot, folderName);
      const editDir = path.join(editsRoot, folderName);

      const chamada = findMediaFile(recDir, ['chamada_tratado', 'chamada', 'camera_chamada']);
      const demo = findMediaFile(recDir, ['demo']);
      const tela = findMediaFile(recDir, ['tela']);
      const camera = findMediaFile(recDir, ['camera_01', 'camera']);

      const workflowType = chamada && demo ? 'demo_short' : tela ? 'long_video' : 'unknown';
      const outputs = fs.existsSync(editDir) ? fs.readdirSync(editDir) : [];

      const media = {};
      for (const [k, f] of Object.entries({ chamada, demo, tela, camera })) {
        if (f) {
          const p = probeVideoCached(f, probesCache);
          media[k] = {
            file: path.relative(REPO_ROOT, f).replace(/\\/g, '/'),
            durationSec: p.durationSec,
            aspectRatio: p.aspectRatio,
          };
        }
      }

      folders.push({
        folder: folderName,
        workflowType,
        status: outputs.some((f) => f.endsWith('.mp4')) ? 'edited' : 'pending',
        hasCaptions: outputs.includes('captions.json'),
        hasSeo: outputs.includes('copy_youtube.md'),
        outputs,
        media,
      });
    }
  }

  writeJsonSafe(PROBES_CACHE_PATH, probesCache);

  const sourceHash = computeSourceHash();
  const bundleMeta = readJsonSafe(BUNDLE_META_PATH, null);
  const overlaysMeta = readJsonSafe(OVERLAYS_META_PATH, null);

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        folders,
        cache: {
          bundleCached: Boolean(bundleMeta && bundleMeta.sourceHash === sourceHash && fs.existsSync(path.join(BUNDLE_DIR, 'index.html'))),
          overlaysCached: Boolean(overlaysMeta && fs.existsSync(path.join(OVERLAYS_DIR, 'overlay_base.png'))),
          probeCount: Object.keys(probesCache).length,
        },
      },
      null,
      2,
    ),
  );
}

function cmdWarmup(flags) {
  const force = Boolean(flags.force);
  const probesCache = readJsonSafe(PROBES_CACHE_PATH, {});

  const staticRes = ensurePublicStatic();

  let probeHits = 0;
  let probeMisses = 0;
  const dirsToProbe = [path.join(REPO_ROOT, 'intro'), path.join(REPO_ROOT, 'gravações')];
  for (const dir of dirsToProbe) {
    for (const file of collectFilesRecursive(dir)) {
      if (VIDEO_EXTS.includes(path.extname(file).toLowerCase())) {
        const res = probeVideoCached(file, probesCache);
        if (res.cached) probeHits += 1;
        else probeMisses += 1;
      }
    }
  }
  writeJsonSafe(PROBES_CACHE_PATH, probesCache);

  const bundleRes = ensureRemotionBundle(force);
  const overlayRes = ensureCachedOverlays(bundleRes.bundleDir, force);

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        publicStaticFilesCopied: staticRes.filesCopied,
        probes: { hits: probeHits, computed: probeMisses, total: Object.keys(probesCache).length },
        bundle: { cached: bundleRes.cached, sourceHash: bundleRes.sourceHash.slice(0, 12) },
        overlays: overlayRes,
      },
      null,
      2,
    ),
  );
}

function cmdPrepareDemoShort(flags) {
  const folder = flags.folder;
  const title = flags.title;
  const description = flags.description || '';
  if (!folder || !title) {
    throw new Error('Uso: prepare-demo-short --folder <pasta> --title "<Título>" [--description "<Desc>"]');
  }

  const preset = loadChannelPreset();
  const probesCache = readJsonSafe(PROBES_CACHE_PATH, {});
  const recDir = path.join(REPO_ROOT, 'gravações', folder);
  const outDir = path.join(REPO_ROOT, 'edição', folder);
  fs.mkdirSync(outDir, { recursive: true });

  const rawChamada = flags['chamada-file']
    ? path.resolve(REPO_ROOT, flags['chamada-file'])
    : findMediaFile(recDir, ['chamada', 'camera_chamada']);
  const rawDemo = flags['demo-file']
    ? path.resolve(REPO_ROOT, flags['demo-file'])
    : findMediaFile(recDir, ['demo', 'tela']);

  if (!rawChamada || !fs.existsSync(rawChamada)) {
    throw new Error(`Vídeo "chamada" não encontrado em ${recDir}`);
  }
  if (!rawDemo || !fs.existsSync(rawDemo)) {
    throw new Error(`Vídeo "demo" não encontrado em ${recDir}`);
  }

  // 1. Trim opcional (cacheado)
  const chamadaTrimmed = applyCachedTrim(rawChamada, folder, 'chamada', flags['trim-chamada']);
  const demoTrimmed = applyCachedTrim(rawDemo, folder, 'demo', flags['trim-demo']);

  // 2. Tratamento de áudio local (cacheado)
  const audioArgs = [TRATAR_AUDIO_PY, chamadaTrimmed.path, '--json'];
  if (flags.force) audioArgs.push('--force');
  const audioExec = spawnSync('python', audioArgs, { cwd: REPO_ROOT, encoding: 'utf8' });
  if (audioExec.status !== 0) {
    throw new Error(`Falha em tratar_audio.py:\n${audioExec.stderr || audioExec.stdout}`);
  }
  const audioResult = JSON.parse(audioExec.stdout.trim().split('\n').pop());
  const treatedChamadaPath = audioResult.results?.[0]?.output || chamadaTrimmed.path;
  const audioCached = Boolean(audioResult.results?.[0]?.cached);

  // 3. Transcrição Faster-Whisper (cacheada + glossário + substituições)
  const captionsOutPath = path.join(outDir, 'captions.json');
  const initialPrompt = `${title}. ${description}. Camis GameDev.`;
  const whisperArgs = [
    TRANSCREVER_PY,
    treatedChamadaPath,
    '--output',
    captionsOutPath,
    '--initial-prompt',
    initialPrompt,
    '--json',
  ];
  if (flags.force) whisperArgs.push('--force');
  const whisperExec = spawnSync('python', whisperArgs, { cwd: REPO_ROOT, encoding: 'utf8' });
  if (whisperExec.status !== 0) {
    throw new Error(`Falha em transcrever_legenda.py:\n${whisperExec.stderr || whisperExec.stdout}`);
  }
  const whisperResult = JSON.parse(whisperExec.stdout.trim().split('\n').pop());

  // 4. Probe cacheado + gravação de demo_short_props.json (com paths relativos ao REPO_ROOT)
  const chamadaMeta = probeVideoCached(treatedChamadaPath, probesCache);
  const demoMeta = probeVideoCached(demoTrimmed.path, probesCache);
  writeJsonSafe(PROBES_CACHE_PATH, probesCache);

  const themeMode = (flags.theme || preset.channel?.defaultTheme || 'light').toLowerCase();
  const palette = (flags.palette || inferPalette(title, description, preset)).toLowerCase();

  const props = {
    title,
    description,
    projectUrl: flags.url || '',
    themeMode,
    palette,
    chamadaSrc: path.relative(REPO_ROOT, treatedChamadaPath).replace(/\\/g, '/'),
    demoSrc: path.relative(REPO_ROOT, demoTrimmed.path).replace(/\\/g, '/'),
    chamadaDurationSec: chamadaMeta.durationSec,
    demoDurationSec: demoMeta.durationSec,
    chamadaAspectRatio: chamadaMeta.aspectRatio,
    demoAspectRatio: demoMeta.aspectRatio,
    hookDurationSec: flags['hook-sec'] ? Number(flags['hook-sec']) : (preset.captionsPreset?.hookDurationSec || 3.5),
    keepDemoAudio: Boolean(flags['keep-demo-audio']),
    captions: readJsonSafe(captionsOutPath, []),
  };

  const propsPath = path.join(outDir, 'demo_short_props.json');
  writeJsonSafe(propsPath, props);

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        folder,
        themeMode,
        palette,
        propsPath: path.relative(REPO_ROOT, propsPath).replace(/\\/g, '/'),
        durations: {
          chamadaSec: chamadaMeta.durationSec,
          demoSec: demoMeta.durationSec,
        },
        cacheHits: {
          audio: audioCached,
          transcription: Boolean(whisperResult.cached),
          chamadaProbe: chamadaMeta.cached,
          demoProbe: demoMeta.cached,
        },
        tokenCount: whisperResult.tokenCount,
        indexedTranscript: whisperResult.indexedTranscript,
      },
      null,
      2,
    ),
  );
}

function cmdPatchCaptions(flags) {
  const folder = flags.folder;
  if (!folder) {
    throw new Error('Uso: patch-captions --folder <pasta> [--set "idx=Texto"] [--replace "de=para"]');
  }

  const outDir = path.join(REPO_ROOT, 'edição', folder);
  const captionsPath = path.join(outDir, 'captions.json');
  const propsPath = path.join(outDir, 'demo_short_props.json');

  const captions = readJsonSafe(captionsPath, null);
  if (!Array.isArray(captions)) {
    throw new Error(`captions.json não encontrado ou inválido em ${captionsPath}`);
  }

  const changes = [];

  for (const spec of getMultiFlag(flags, 'set')) {
    const eqIdx = spec.indexOf('=');
    if (eqIdx === -1) continue;
    const idx = Number(spec.slice(0, eqIdx).trim());
    const newWord = spec.slice(eqIdx + 1).trim();
    if (Number.isInteger(idx) && idx >= 0 && idx < captions.length && newWord) {
      const oldWord = captions[idx].text.trim();
      captions[idx].text = idx === 0 ? newWord : ` ${newWord}`;
      changes.push({ idx, from: oldWord, to: newWord });
    }
  }

  for (const spec of getMultiFlag(flags, 'replace')) {
    const eqIdx = spec.indexOf('=');
    if (eqIdx === -1) continue;
    const fromText = spec.slice(0, eqIdx).trim();
    const toText = spec.slice(eqIdx + 1).trim();
    if (!fromText) continue;
    for (let idx = 0; idx < captions.length; idx++) {
      const current = captions[idx].text.trim();
      if (current.toLowerCase() === fromText.toLowerCase()) {
        captions[idx].text = idx === 0 ? toText : ` ${toText}`;
        changes.push({ idx, from: current, to: toText });
      }
    }
  }

  writeJsonSafe(captionsPath, captions);
  if (fs.existsSync(propsPath)) {
    const props = readJsonSafe(propsPath, {});
    props.captions = captions;
    writeJsonSafe(propsPath, props);
  }

  const indexedTranscript = captions.map((c, idx) => `[${idx}] ${c.text.trim()}`).join(' ');
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        changesCount: changes.length,
        changes,
        indexedTranscript,
      },
      null,
      2,
    ),
  );
}

function runAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ status: code, stdout, stderr });
    });
  });
}

async function cmdRenderDemoShort(flags) {
  const folder = flags.folder;
  if (!folder) {
    throw new Error('Uso: render-demo-short --folder <pasta> [--preset production_short|draft_short]');
  }

  const outDir = path.join(REPO_ROOT, 'edição', folder);
  const propsPath = path.join(outDir, 'demo_short_props.json');
  const baseProps = readJsonSafe(propsPath, null);
  if (!baseProps) {
    throw new Error(`demo_short_props.json não encontrado em ${outDir}. Rode prepare-demo-short primeiro.`);
  }

  const captionsPath = path.join(outDir, 'captions.json');
  if (fs.existsSync(captionsPath)) {
    baseProps.captions = readJsonSafe(captionsPath, baseProps.captions || []);
  }

  const presets = loadRenderPresets();
  const presetName = flags.preset || 'production_short';
  const renderPreset = presets[presetName] || presets.production_short || {};

  const bundleRes = ensureRemotionBundle(Boolean(flags.force));
  const { server, port } = await startEphemeralMediaServer();

  const renderPropsPath = path.join(CACHE_ROOT, `render_props_${folder}.json`);
  const results = [];

  try {
    const chamadaAbs = path.resolve(REPO_ROOT, baseProps.chamadaSrc);
    const demoAbs = path.resolve(REPO_ROOT, baseProps.demoSrc);

    const runtimeProps = {
      ...baseProps,
      chamadaSrc: /^https?:\/\//i.test(baseProps.chamadaSrc)
        ? baseProps.chamadaSrc
        : toMediaUrl(port, chamadaAbs),
      demoSrc: /^https?:\/\//i.test(baseProps.demoSrc)
        ? baseProps.demoSrc
        : toMediaUrl(port, demoAbs),
    };
    writeJsonSafe(renderPropsPath, runtimeProps);

    const allTargets = [
      { id: 'ChamadaShort', out: path.join(outDir, 'chamada_editada.mp4') },
      { id: 'DemoShort', out: path.join(outDir, 'demo_editada.mp4') },
      { id: 'ChamadaDemoShort', out: path.join(outDir, 'chamada_demo_editada.mp4') },
    ];

    const targets = flags.only
      ? allTargets.filter((t) => t.id.toLowerCase() === String(flags.only).toLowerCase())
      : allTargets;

    if (targets.length === 0) {
      throw new Error(`Composição inválida em --only: ${flags.only}`);
    }

    for (const target of targets) {
      const startMs = Date.now();
      const remotionArgs = [
        REMOTION_CLI_JS,
        'render',
        bundleRes.bundleDir,
        target.id,
        target.out,
        `--props=${renderPropsPath}`,
        `--log=${renderPreset.logLevel || 'error'}`,
      ];
      if (renderPreset.scale && renderPreset.scale !== 1) {
        remotionArgs.push(`--scale=${renderPreset.scale}`);
      }
      if (renderPreset.crf) {
        remotionArgs.push(`--crf=${renderPreset.crf}`);
      }
      if (renderPreset.x264Preset) {
        remotionArgs.push(`--x264-preset=${renderPreset.x264Preset}`);
      }
      if (renderPreset.jpegQuality) {
        remotionArgs.push(`--jpeg-quality=${renderPreset.jpegQuality}`);
      }
      if (flags.frames) {
        remotionArgs.push(`--frames=${flags.frames}`);
      }

      const res = await runAsync(process.execPath, remotionArgs, {
        cwd: REPO_ROOT,
      });

      if (res.status !== 0) {
        throw new Error(`Falha ao renderizar ${target.id}:\n${res.stderr || res.stdout}`);
      }

      const sizeMb = fs.existsSync(target.out)
        ? Number((fs.statSync(target.out).size / (1024 * 1024)).toFixed(2))
        : 0;

      results.push({
        composition: target.id,
        output: path.relative(REPO_ROOT, target.out).replace(/\\/g, '/'),
        sizeMB: sizeMb,
        elapsedSec: Number(((Date.now() - startMs) / 1000).toFixed(2)),
      });
    }
  } finally {
    server.close();
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        bundleCached: bundleRes.cached,
        preset: presetName,
        results,
      },
      null,
      2,
    ),
  );
}

function cmdInitSeo(flags) {
  const folder = flags.folder;
  const mode = flags.mode || 'demo_short';
  if (!folder) {
    throw new Error('Uso: init-seo --folder <pasta> --mode demo_short|long_video [--title "..."] [--description "..."] [--url "..."]');
  }

  const preset = loadChannelPreset();
  const outDir = path.join(REPO_ROOT, 'edição', folder);
  fs.mkdirSync(outDir, { recursive: true });
  const props = readJsonSafe(path.join(outDir, 'demo_short_props.json'), {});

  const title = flags.title || props.title || folder;
  const description = flags.description || props.description || '';
  const projectUrl = flags.url || props.projectUrl || '';
  const palette = props.palette || inferPalette(title, description, preset);
  const portfolioUrl = preset.channel?.portfolioUrl || 'http://cmbelem.vercel.app/';

  const baseTags = preset.seoDefaults?.baseTags || ['camis gamedev', 'gamedev brasil', 'programacao'];
  const paletteHashtags = (preset.seoDefaults?.hashtagsByPalette?.[palette] || ['#GameDev', '#Programacao', '#CamisGameDev']).join(' ');
  const tagsLine = baseTags.join(', ');

  let content = '';
  if (mode === 'demo_short') {
    content = `# 📌 Metadados & SEO (3 Shorts) — ${title}

**Projeto:** ${title}
**Resumo:** ${description}
**Canal:** Camis GameDev
**Portfólio:** ${portfolioUrl}
${projectUrl ? `**Link do Projeto:** ${projectUrl}\n` : ''}
---

## 🎙️ Short 1 — Pitch / Apresentação (\`chamada_editada.mp4\`)
*Foco: storytelling, problema resolvido e gancho pessoal.*

### Títulos (< 60 chars)
1. ${title} — Por que eu criei isso! #Shorts
2. <!-- Opção 2 -->
3. <!-- Opção 3 -->

### Descrição
\`\`\`text
<!-- Gancho curto (até 140 chars) + contexto pessoal do projeto ${title}. -->

👉 Portfólio & Projetos: ${portfolioUrl}
${projectUrl ? `🔗 Projeto: ${projectUrl}\n` : ''}
#Shorts ${paletteHashtags}
\`\`\`

### Tags
\`\`\`text
${tagsLine}
\`\`\`

---

## 💻 Short 2 — Showcase / Demo Visual (\`demo_editada.mp4\`)
*Foco: resultado visual em execução e curiosidade técnica.*

### Títulos (< 60 chars)
1. Veja ${title} funcionando na prática! #Shorts
2. <!-- Opção 2 -->
3. <!-- Opção 3 -->

### Descrição
\`\`\`text
<!-- Gancho focado na interface/funcionamento de ${title}. ${description} -->

👉 Conheça mais projetos: ${portfolioUrl}
${projectUrl ? `🔗 Teste / Código: ${projectUrl}\n` : ''}
#Shorts ${paletteHashtags}
\`\`\`

### Tags
\`\`\`text
${tagsLine}
\`\`\`

---

## 🚀 Short 3 — Completo (\`chamada_demo_editada.mp4\`)
*Foco: explicação + demonstração prática + CTA.*

### Títulos (< 60 chars)
1. Como ficou ${title} rodando ao vivo! #Shorts
2. <!-- Opção 2 -->
3. <!-- Opção 3 -->

### Descrição
\`\`\`text
<!-- Resumo completo: o que é ${title} e o resultado na tela. -->

👉 Portfólio completo: ${portfolioUrl}
${projectUrl ? `🔗 Acesse o projeto: ${projectUrl}\n` : ''}
#Shorts ${paletteHashtags}
\`\`\`

### Tags
\`\`\`text
${tagsLine}
\`\`\`
`;
  } else {
    content = `# 📌 Metadados de Publicação & SEO — ${title}

**Tema:** ${title}
**Canal:** Camis GameDev
**Link Oficial:** ${portfolioUrl}

---

## 🎥 1. VÍDEO LONGO
### Títulos (< 60 chars)
1. ${title}
2. <!-- Opção 2 -->
3. <!-- Opção 3 -->
4. <!-- Opção 4 -->

### Descrição
\`\`\`text
<!-- Primeiras 2 linhas de gancho (< 160 chars) com palavra-chave principal -->

🔗 Conheça meus projetos e portfólio:
👉 ${portfolioUrl}

⏱️ Capítulos / Minutagem:
00:00 - Introdução

🛠️ Tecnologias e Conceitos Abordados:
- 

${paletteHashtags}
\`\`\`

### Tags
\`\`\`text
${tagsLine}
\`\`\`

---

## 📱 2. SHORT (\`short_01.mp4\`)
### Título
**${title} #Shorts**

### Descrição
\`\`\`text
<!-- Gancho curto + convite para o vídeo completo no @CamisGameDev -->

👉 Portfólio: ${portfolioUrl}

#Shorts ${paletteHashtags}
\`\`\`
`;
  }

  const seoPath = path.join(outDir, 'copy_youtube.md');
  fs.writeFileSync(seoPath, content, 'utf8');
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        seoPath: path.relative(REPO_ROOT, seoPath).replace(/\\/g, '/'),
        mode,
        palette,
      },
      null,
      2,
    ),
  );
}

async function main() {
  const flags = parseFlags(process.argv.slice(2));
  const cmd = flags._[0];

  switch (cmd) {
    case 'inspect':
      cmdInspect();
      break;
    case 'warmup':
      cmdWarmup(flags);
      break;
    case 'prepare-demo-short':
      cmdPrepareDemoShort(flags);
      break;
    case 'patch-captions':
      cmdPatchCaptions(flags);
      break;
    case 'render-demo-short':
      await cmdRenderDemoShort(flags);
      break;
    case 'init-seo':
      cmdInitSeo(flags);
      break;
    default:
      console.log(
        'Subcomandos disponíveis: inspect | warmup | prepare-demo-short | patch-captions | render-demo-short | init-seo',
      );
      process.exit(cmd ? 1 : 0);
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ status: 'error', error: err.message }));
  process.exit(1);
});
