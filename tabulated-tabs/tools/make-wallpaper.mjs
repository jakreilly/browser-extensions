// Draws the default wallpaper (an original dark abstract) on a canvas in headless Chromium and saves it as JPEG.
// Usage: node tools/make-wallpaper.mjs <path to chrome or chromium> ext/wallpapers/abstract-dark.jpg [seed]
// Seed 7 makes the shipped image; any other seed gives a variation. Needs Node 22+ (global WebSocket).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join } from 'node:path';
const [chrome, out, seedArg] = process.argv.slice(2);
const W = 2560, H = 1440, port = 9233;
const p = spawn(chrome, ['--headless=new', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'wall-'))}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let t; for (let i = 0; i < 40; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); if (t) break; } catch {} await sleep(300); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); pend.get(m.id)?.(m); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const draw = `(() => {
  let s = ${Number(seedArg) || 7};
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const W = ${W}, H = ${H};
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0d1018'); bg.addColorStop(0.55, '#080a10'); bg.addColorStop(1, '#05060a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // soft glow fields
  const glows = [[0.18, 0.12, 900, '72,98,170', 0.34], [0.86, 0.9, 1000, '46,62,120', 0.38], [0.62, 0.34, 700, '201,162,74', 0.13], [0.3, 0.8, 650, '90,70,140', 0.16]];
  for (const [x, y, r, rgb, a] of glows) {
    const rg = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, r);
    rg.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); rg.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }
  // flowing ribbons of thin lines
  g.globalCompositeOperation = 'lighter';
  const bands = [[0.52, 0.12, '201,162,74', 70, 0.05], [0.6, 0.18, '120,150,230', 90, 0.04]];
  for (const [cy, amp, rgb, n, a] of bands) {
    const ph = rnd() * 6.28, f1 = 0.9 + rnd() * 0.6, f2 = 2.1 + rnd() * 0.8;
    for (let i = 0; i < n; i++) {
      const k = i / n, off = (k - 0.5) * 0.22;
      g.beginPath();
      for (let x = -20; x <= W + 20; x += 8) {
        const u = x / W;
        const y = H * (cy + off * (0.6 + 0.4 * Math.sin(u * 3.1 + ph))
          + amp * Math.sin(u * 6.28 * f1 * 0.5 + ph + k * 1.3) * (0.55 + 0.45 * Math.cos(u * 3.14))
          + 0.03 * Math.sin(u * 6.28 * f2 + k * 4));
        x < 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      const edge = 1 - Math.abs(k - 0.5) * 2;
      g.strokeStyle = 'rgba(' + rgb + ',' + (a * (0.35 + edge)) + ')';
      g.lineWidth = 1.2; g.stroke();
    }
  }
  g.globalCompositeOperation = 'source-over';
  // vignette
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  // fine grain
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 7; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.88).split(',')[1];
})()`;
const r = await send('Runtime.evaluate', { expression: draw, returnByValue: true });
writeFileSync(out, Buffer.from(r.result.result.value, 'base64'));
ws.close(); p.kill(); console.log('wrote', out);
