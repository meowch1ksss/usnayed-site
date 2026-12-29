import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9337;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [widthArg = '1440', target = 'final', out = '.audit/cook-view.png'] = process.argv.slice(2);
const width = Number(widthArg);

const profile = path.join(process.env.TEMP || '.', `cook-shot-${Date.now()}`);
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
const errors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
  } else if (m.method === 'Runtime.exceptionThrown') {
    errors.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push('CONSOLE: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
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
await cmd('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });

const loaded = once('Page.loadEventFired');
await cmd('Page.navigate', { url: 'http://127.0.0.1:8765/index.html' });
await loaded;
await sleep(1600);

const prep = `(async () => {
  const btn = [...document.querySelectorAll('button')].find((b) => /Принять/.test(b.textContent || ''));
  if (btn) btn.click();
  document.documentElement.style.scrollBehavior = 'auto';
  const els = [...document.querySelectorAll('.cook3d__step')];
  const vh = window.innerHeight;
  const t = ${JSON.stringify(target)};
  let y;
  if (t === 'final') {
    const r = els[els.length - 1].getBoundingClientRect();
    y = window.scrollY + r.bottom - vh * 0.5;
  } else if (t === 'start') {
    const r = els[0].getBoundingClientRect();
    y = window.scrollY + r.top - vh * 0.5;
  } else {
    const r = els[Number(t) - 1].getBoundingClientRect();
    y = window.scrollY + r.top - vh * 0.5 + r.height * 0.35;
  }
  window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
  return JSON.stringify({ scrollY: Math.round(window.scrollY), height: document.documentElement.scrollHeight });
})()`;
const prepRes = await cmd('Runtime.evaluate', { expression: prep, returnByValue: true, awaitPromise: true });
console.log('prep:', prepRes.result.value);
await sleep(2600);

const state = await cmd('Runtime.evaluate', {
  expression: `JSON.stringify({
    scrollY: Math.round(window.scrollY),
    active: [...document.querySelectorAll('.cook3d__step')].findIndex((el) => el.classList.contains('is-active')),
    canvas: (() => { const c = document.getElementById('cookCanvas'); return { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }; })(),
    stage: (() => { const el = document.querySelector('.cook3d__stage'); const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { top: Math.round(r.top), left: Math.round(r.left), h: Math.round(r.height), cssTop: cs.top, pos: cs.position }; })(),
  })`,
  returnByValue: true,
});
console.log('state:', state.result.value);

const shot = await cmd('Page.captureScreenshot', { format: 'png' });
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, Buffer.from(shot.data, 'base64'));
console.log('saved', out);
if (errors.length) console.log('errors:\n' + errors.join('\n'));
ws.close();
child.kill();
await sleep(200);
