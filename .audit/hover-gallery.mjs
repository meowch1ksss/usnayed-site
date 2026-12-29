import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9338;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const width = 1440;
const height = 900;
const profile = path.join(process.env.TEMP || '.', `gallery-hover-${Date.now()}`);
const child = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore', windowsHide: true });

let browserWs;
for (let i = 0; i < 100; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    if (res.ok) { browserWs = (await res.json()).webSocketDebuggerUrl; break; }
  } catch { /* wait */ }
  await sleep(150);
}
if (!browserWs) throw new Error('no debugger');
const ws = new WebSocket(browserWs);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let seq = 0;
const pending = new Map();
const events = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
  } else if (m.method) {
    const list = events.get(m.method);
    if (list?.length) list.shift()(m.params);
  }
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
const once = (method) => new Promise((resolve) => {
  const list = events.get(method) ?? [];
  list.push(resolve);
  events.set(method, list);
});
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const cmd = (m, p) => send(m, p, sessionId);
await cmd('Page.enable');
await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
await cmd('Emulation.setTouchEmulationEnabled', { enabled: false });
const loaded = once('Page.loadEventFired');
await cmd('Page.navigate', { url: `file:///${ROOT.replace(/\\/g, '/')}/index.html` });
await loaded;
await sleep(1500);
const posRes = await cmd('Runtime.evaluate', {
  expression: `(() => {
    const grid = document.querySelector('.gallery-grid');
    const f = grid && grid.querySelector('figure');
    if (!f) return 'no figure';
    grid.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = f.getBoundingClientRect();
    return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  })()`,
  returnByValue: true,
});
console.log('pos', posRes.result.value);
const pos = JSON.parse(posRes.result.value);
await sleep(500);
await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y, button: 'none' });
await sleep(1000);
const info = await cmd('Runtime.evaluate', {
  expression: `(() => {
    const f = document.querySelector('.gallery-grid figure');
    const cs = getComputedStyle(f);
    const a = getComputedStyle(f, '::after');
    const b = getComputedStyle(f, '::before');
    return JSON.stringify({
      hover: f.matches(':hover'),
      cls: f.className,
      rect: (() => { const r = f.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })(),
      transform: cs.transform,
      boxShadow: cs.boxShadow,
      border: cs.border,
      outline: cs.outline,
      filter: cs.filter,
      padding: cs.padding,
      overflow: cs.overflow,
      borderRadius: cs.borderRadius,
      bg: cs.backgroundImage,
      after: { display: a.display, content: a.content, inset: a.inset, border: a.border, boxShadow: a.boxShadow, background: a.backgroundImage },
      before: { display: b.display, content: b.content },
      figcap: (() => { const c = getComputedStyle(f.querySelector('figcaption')); return { transform: c.transform, transition: c.transition, background: c.backgroundImage, color: c.color }; })(),
      img: [...f.querySelectorAll('img')].length,
      html: f.outerHTML.slice(0, 500)
    });
  })()`,
  returnByValue: true,
});
console.log(info.result.value);
const shot = await cmd('Page.captureScreenshot', { format: 'png' });
await mkdir(path.join(ROOT, '.audit'), { recursive: true });
await writeFile(path.join(ROOT, '.audit', 'hover-gallery.png'), Buffer.from(shot.data, 'base64'));
console.log('saved');
ws.close();
child.kill();
await sleep(200);
