// EMBER SKY COURIER — screenshot capture via Chrome DevTools Protocol.
// Takes 4 deterministic shots of the game with headless Chrome:
//   01-title  (?shot=title)  02-gates (?shot=mid)
//   03-drop   (?shot=drop)   04-sunset (?shot=end)
// Run: node scripts/shot.js
// This Hatch Chromium build ignores --screenshot, so we drive it over CDP
// with Node's built-in fetch + WebSocket (no dependencies). The build also
// requires a Hatch WebGL domain policy at startup: a versioned allowlist
// file + its sha256, generated here in the OS temp dir.
// SPDX-License-Identifier: MIT
'use strict';
const { spawn, execSync } = require('node:child_process');
const { existsSync, statSync, writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createHash } = require('node:crypto');

const ROOT = join(__dirname, '..');
const GAME = join(ROOT, 'game', 'index.html');
const OUT = join(ROOT, 'screenshots');
const PORT = 9333;

const CHROME_CANDIDATES = ['/opt/meta-chromium/chrome', 'google-chrome', 'chromium', 'chromium-browser'];
function findChrome() {
  for (const c of CHROME_CANDIDATES) {
    if (c.startsWith('/')) { if (existsSync(c)) return c; continue; }
    try { execSync('which ' + c, { stdio: 'ignore' }); return c; } catch { /* try next */ }
  }
  return null;
}

const SHOTS = [
  { file: '01-title.png', shot: 'title' },
  { file: '02-gates.png', shot: 'mid' },
  { file: '03-drop.png', shot: 'drop' },
  { file: '04-sunset.png', shot: 'end' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForChrome() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + PORT + '/json/version');
      if (res.ok) return true;
    } catch { /* not up yet */ }
    await sleep(500);
  }
  return false;
}

async function capture(wsUrl, url, outPath) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve; ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  const send = (method, params) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  await send('Page.enable');
  await send('Page.navigate', { url });
  await sleep(3500); // let the rAF loop draw several frames
  // v2: clip scale 0.8 (~1024x511) keeps the detailed v2 frames under 256 KiB.
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1280, height: 639, scale: 0.8 } });
  if (!shot.result || !shot.result.data) throw new Error('captureScreenshot returned no data for ' + url);
  writeFileSync(outPath, Buffer.from(shot.result.data, 'base64'));
  ws.close();
}

async function main() {
  const chrome = findChrome();
  if (!chrome) { console.error('FAIL: no headless Chrome found'); process.exit(1); }
  console.log('Chrome: ' + chrome);

  // Hatch WebGL domain policy (required at startup by this build).
  const work = join(tmpdir(), 'esc-shot');
  mkdirSync(work, { recursive: true });
  const policy = 'hatch-webgl-allowed-domains-v1\nexample.com\n';
  const policyFile = join(work, 'domains.txt');
  writeFileSync(policyFile, policy);
  const sha = createHash('sha256').update(policy).digest('hex');

  const child = spawn(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    '--user-data-dir=' + join(work, 'profile'),
    '--remote-debugging-port=' + PORT,
    '--hatch-webgl-allowed-domains-file=' + policyFile,
    '--hatch-webgl-allowed-domains-sha256=' + sha,
    '--window-size=1200,675', '--hide-scrollbars', // v2: 1200x675 keeps PNGs under 256 KiB
    'about:blank',
  ], { stdio: 'ignore' });
  try {
    if (!await waitForChrome()) throw new Error('Chrome DevTools endpoint never came up');
    for (const s of SHOTS) {
      const url = 'file://' + GAME + '?shot=' + s.shot;
      const target = await (await fetch(
        'http://127.0.0.1:' + PORT + '/json/new?' + new URLSearchParams({ url }),
        { method: 'PUT' })).json();
      try {
        await capture(target.webSocketDebuggerUrl, url, join(OUT, s.file));
      } finally {
        try {
          await fetch('http://127.0.0.1:' + PORT + '/json/close/' + target.id);
        } catch { /* already closed */ }
      }
      const bytes = statSync(join(OUT, s.file)).size;
      const ok = bytes > 0 && bytes <= 256 * 1024;
      console.log((ok ? '  OK  ' : '  BAD ') + s.file + ' (' + bytes + ' bytes, limit 262144)');
      if (!ok) process.exit(1);
    }
    console.log('ALL 4 SCREENSHOTS OK');
  } finally {
    child.kill('SIGKILL');
  }
}
main().catch((err) => { console.error('FAIL: ' + (err && err.message)); process.exit(1); });
