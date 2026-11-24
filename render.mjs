// Renders index.html to a seamless MP4 loop (or still PNGs) using the Chrome
// already installed on this Mac in headless mode. No npm packages needed.
//
//   node render.mjs                     -> christmas-night-loop.mp4 (one 120 s loop, 30 fps)
//   node render.mjs --stills 0,30,70    -> stills/frame_<t>.png for a quick look
//   node render.mjs --fps 24            -> lower frame rate
//
// To make a long video from the loop without re-encoding:
//   ffmpeg -stream_loop 59 -i christmas-night-loop.mp4 -c copy christmas-night-2hr.mp4

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const fps = Number(opt('--fps', 30));
const stills = opt('--stills', null);
const out = opt('--out', join(here, 'christmas-night-loop.mp4'));
const port = 9300 + Math.floor(Math.random() * 500);

const profile = mkdtempSync(join(tmpdir(), 'xmas-render-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1920,1080', '--hide-scrollbars', '--mute-audio', '--no-first-run',
  pathToFileURL(join(here, 'index.html')).href + '?capture=1',
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function target() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find(p => p.type === 'page' && p.url.includes('index.html'));
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

const ws = new WebSocket(await target());
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const waiting = new Map();
ws.addEventListener('message', ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
});
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = nextId++;
  waiting.set(id, m => m.error ? rej(new Error(m.error.message)) : res(m.result));
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;

for (let i = 0; i < 50 && !(await evaluate('typeof renderAt === "function"')); i++) await sleep(100);
const LOOP = await evaluate('LOOP');
const grab = async (t, type) => {
  const url = await evaluate(`renderAt(${t}); document.getElementById('c').toDataURL('${type}', 0.95)`);
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
};

try {
  if (stills) {
    mkdirSync(join(here, 'stills'), { recursive: true });
    for (const t of stills.split(',').map(Number)) {
      const f = join(here, 'stills', `frame_${t}.png`);
      writeFileSync(f, await grab(t, 'image/png'));
      console.log('wrote', f);
    }
  } else {
    const frames = Math.round(LOOP * fps);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps),
      '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-tune', 'animation',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const started = Date.now();
    for (let f = 0; f < frames; f++) {
      const jpg = await grab(f / fps, 'image/jpeg');
      if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % (fps * 10) === 0) process.stdout.write(`\r${f}/${frames} frames, ${Math.round((Date.now() - started) / 1000)} s`);
    }
    ff.stdin.end();
    await new Promise(r => ff.on('close', r));
    console.log(`\nwrote ${out} (${frames} frames, ${LOOP} s loop at ${fps} fps)`);
  }
} finally {
  ws.close();
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
