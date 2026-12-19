#!/usr/bin/env node
// Development-time generator for BlanketRun's AI visuals (Gemini image models).
// The app never calls Gemini: this script runs once, saves optimized .webp files
// into client/src/assets/ai/, and records the model + prompt of each file in
// manifest.json so it is always clear which assets really came from Gemini.
//
// Usage (from the repo root):
//   node scripts/generate-visuals.mjs --check        # list models, probe one image call, generate nothing
//   node scripts/generate-visuals.mjs                # generate every missing asset
//   node scripts/generate-visuals.mjs --only marker-shelter --force
//
// Config (environment or a gitignored .env in the repo root or server/):
//   GEMINI_API_KEY      required
//   GEMINI_IMAGE_MODEL  optional, e.g. gemini-2.5-flash-image (default: auto-detect an image model)
//   EDGE_PATH           optional, Chromium-based browser used to encode WebP
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'client', 'src', 'assets', 'ai');
const RAW_DIR = join(ROOT, 'scripts', '.cache', 'visuals'); // gitignored originals
const MANIFEST = join(OUT_DIR, 'manifest.json');
const API = 'https://generativelanguage.googleapis.com/v1beta';
const PAUSE_MS = 8000; // stay well under per-minute limits

// ---------------------------------------------------------------- config
function loadDotEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadDotEnv(join(ROOT, '.env'));
loadDotEnv(join(ROOT, 'server', '.env'));

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const KEY = process.env.GEMINI_API_KEY;

// ---------------------------------------------------------------- assets
const STYLE =
  'Semi-realistic photorealistic photograph, natural human proportions and realistic faces, warm compassionate winter atmosphere in North India, ' +
  'professional soft lighting, subtle cinematic depth of field, premium social-impact NGO aesthetic, colour palette of deep navy, ice blue, warm orange and neutral winter tones. ' +
  'No text, no logos, no watermarks, no cartoon, no flat vector art, no exaggerated AI effects.';
const MARKER =
  'Single clear subject centred, filling the middle of a square frame, simple soft plain background, readable as a tiny round map icon. ' + STYLE;

export const ASSETS = [
  { name: 'donor-hero', w: 1200, h: 520, aspect: '16:9', prompt: `A smiling donor handing a stack of neatly folded thick winter blankets to a volunteer at a donation desk. ${STYLE}` },
  { name: 'donor-donation', w: 960, h: 540, aspect: '16:9', prompt: `A person placing warm jackets and knitted sweaters into a cardboard donation box on a table. ${STYLE}` },
  { name: 'donor-essentials', w: 960, h: 540, aspect: '16:9', prompt: `Neatly arranged winter essentials on a wooden table: folded blankets, jackets, sweaters, woollen caps and gloves. ${STYLE}` },
  { name: 'shelter-hero', w: 1200, h: 520, aspect: '16:9', prompt: `Inside a clean, warm night shelter, staff handing warm clothing and blankets to grateful adults and an elderly person. ${STYLE}` },
  { name: 'shelter-supplies', w: 960, h: 540, aspect: '16:9', prompt: `Volunteers organizing and stacking donated blankets, jackets and sweaters on shelves in a shelter storeroom. ${STYLE}` },
  { name: 'volunteer-hero', w: 1200, h: 520, aspect: '16:9', prompt: `A young volunteer in a navy jacket and orange scarf carrying a large bundle of blankets along a cold misty street at dusk. ${STYLE}` },
  { name: 'volunteer-delivery', w: 960, h: 540, aspect: '16:9', prompt: `A volunteer delivering a sealed bundle of winter supplies at the entrance of a night shelter, a shelter worker receiving it. ${STYLE}` },
  { name: 'volunteer-drive', w: 960, h: 540, aspect: '16:9', prompt: `A volunteer coordinator with a tablet organizing a winter donation drive, boxes of blankets around, other volunteers in the background. ${STYLE}` },
  { name: 'marker-donor', w: 128, h: 128, aspect: '1:1', prompt: `A cardboard donation box overflowing with folded winter blankets. ${MARKER}` },
  { name: 'marker-shelter', w: 128, h: 128, aspect: '1:1', prompt: `A small warm-lit shelter house with a glowing doorway on a cold winter evening. ${MARKER}` },
  { name: 'marker-volunteer', w: 128, h: 128, aspect: '1:1', prompt: `A volunteer in a navy jacket carrying a big orange winter donation bag over the shoulder, upper body. ${MARKER}` },
  { name: 'marker-collection-centre', w: 128, h: 128, aspect: '1:1', prompt: `A small warehouse interior with organised shelves of donated blankets and labelled boxes. ${MARKER}` },
];

// ---------------------------------------------------------------- Gemini
async function gemini(path, init = {}) {
  const res = await fetch(`${API}/${path}`, { ...init, headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(body.error?.message || `HTTP ${res.status}`);
    e.status = res.status;
    e.reason = body.error?.status;
    throw e;
  }
  return body;
}

async function listImageModels() {
  const models = [];
  let pageToken;
  do {
    const r = await gemini(`models?pageSize=200${pageToken ? `&pageToken=${pageToken}` : ''}`);
    models.push(...(r.models || []));
    pageToken = r.nextPageToken;
  } while (pageToken);
  // Image-capable Gemini models carry "image" in their id and support generateContent.
  return models
    .filter((m) => /image/i.test(m.name) && m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''));
}

async function generateImage(model, asset, withAspect = true) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: asset.prompt }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], ...(withAspect ? { imageConfig: { aspectRatio: asset.aspect } } : {}) },
  };
  let r;
  try {
    r = await gemini(`models/${model}:generateContent`, { method: 'POST', body: JSON.stringify(body) });
  } catch (e) {
    // Older image models reject imageConfig: retry once without it.
    if (withAspect && e.status === 400 && /imageConfig|aspect/i.test(e.message)) return generateImage(model, asset, false);
    throw e;
  }
  const part = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) {
    const why = r.candidates?.[0]?.finishReason || r.promptFeedback?.blockReason || 'no image in response';
    throw Object.assign(new Error(`Model returned no image (${why})`), { status: 0 });
  }
  return { mime: part.inlineData.mimeType, data: Buffer.from(part.inlineData.data, 'base64') };
}

// ---------------------------------------------------------------- WebP via headless Edge (no native npm binaries)
async function openBrowser() {
  const exe = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const port = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(RAW_DIR, 'profile')}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let targets = [];
  for (let i = 0; i < 50 && !targets.some((t) => t.type === 'page'); i++) {
    await new Promise((r) => setTimeout(r, 200));
    targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => []);
  }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (pending.has(m.id)) pending.get(m.id)(m), pending.delete(m.id);
  });
  const evaluate = (expression) =>
    new Promise((r) => {
      const n = ++id;
      pending.set(n, (m) => r(m.result?.result?.value));
      ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
  return { evaluate, close: () => (ws.close(), proc.kill()) };
}

/** Cover-crops to w x h and encodes WebP; lowers quality until under the size budget. */
async function toWebp(browser, { mime, data }, w, h) {
  const budget = w <= 160 ? 12_000 : 120_000;
  const src = `data:${mime};base64,${data.toString('base64')}`;
  const out = await browser.evaluate(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify(src)}; await img.decode();
    const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h};
    const s = Math.max(${w} / img.width, ${h} / img.height);
    const dw = img.width * s, dh = img.height * s;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(img, (${w} - dw) / 2, (${h} - dh) / 2, dw, dh);
    for (const q of [0.82, 0.74, 0.66, 0.58, 0.5]) {
      const url = c.toDataURL('image/webp', q);
      if (url.length * 0.75 <= ${budget} || q === 0.5) return url;
    }
  })()`);
  if (!out?.startsWith('data:image/webp')) throw new Error('WebP encoding failed in the browser');
  return Buffer.from(out.split(',')[1], 'base64');
}

// ---------------------------------------------------------------- main
async function main() {
  if (!KEY) {
    console.error('GEMINI_API_KEY is not set. Put it in a gitignored .env (repo root or server/) and run again.');
    process.exit(1);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(RAW_DIR, { recursive: true });

  const available = await listImageModels();
  console.log('Image-capable models visible to this key:', available.length ? available.join(', ') : '(none)');
  const model = process.env.GEMINI_IMAGE_MODEL || available.find((m) => /flash.*image/i.test(m)) || available[0];
  if (!model) {
    console.error('No image-generation model is available to this key. Nothing generated.');
    process.exit(2);
  }
  if (process.env.GEMINI_IMAGE_MODEL && !available.includes(model)) console.warn(`Note: ${model} was not in the model list; trying it anyway.`);
  console.log('Using model:', model);

  const only = opt('--only');
  const todo = ASSETS.filter((a) => (!only || a.name === only) && (flag('--force') || !existsSync(join(OUT_DIR, `${a.name}.webp`))));
  if (flag('--check')) todo.splice(1); // probe a single image, write nothing
  if (!todo.length) return console.log('All assets already exist. Use --force to regenerate.');

  const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { note: 'Generated with Google Gemini by scripts/generate-visuals.mjs. AI-generated illustrations, not photos of real events.', assets: {} };
  const browser = flag('--check') ? null : await openBrowser();
  let made = 0;
  try {
    for (const [i, asset] of todo.entries()) {
      if (i) await new Promise((r) => setTimeout(r, PAUSE_MS));
      process.stdout.write(`- ${asset.name} ... `);
      let img;
      try {
        img = await generateImage(model, asset);
      } catch (e) {
        console.log(`FAILED: ${e.message}`);
        if (e.status === 429 || e.reason === 'RESOURCE_EXHAUSTED') {
          console.error('\nQuota/rate limit reached (on the free tier image models usually have no quota). Stopping without retrying.');
          break;
        }
        if (e.status === 401 || e.status === 403) break;
        continue;
      }
      if (flag('--check')) {
        console.log(`OK: the model returned a ${img.mime} image (${Math.round(img.data.length / 1024)} KB). Nothing saved (--check).`);
        break;
      }
      writeFileSync(join(RAW_DIR, `${asset.name}.${img.mime.split('/')[1] || 'png'}`), img.data);
      const webp = await toWebp(browser, img, asset.w, asset.h);
      writeFileSync(join(OUT_DIR, `${asset.name}.webp`), webp);
      manifest.assets[asset.name] = { file: `${asset.name}.webp`, model, prompt: asset.prompt, size: `${asset.w}x${asset.h}`, bytes: webp.length, generatedAt: new Date().toISOString() };
      writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
      made += 1;
      console.log(`saved (${Math.round(webp.length / 1024)} KB)`);
    }
  } finally {
    browser?.close();
  }
  if (!flag('--check')) console.log(`\n${made} of ${todo.length} generated. Manifest: client/src/assets/ai/manifest.json`);
}

main().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
