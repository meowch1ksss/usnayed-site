import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9344;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(process.env.TEMP || '.', `profile-ui-${Date.now()}`)}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
let browserWs;
for (let i = 0; i < 100; i++) {
  try { const res = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (res.ok) { browserWs = (await res.json()).webSocketDebuggerUrl; break; } } catch {}
  await sleep(150);
}
if (!browserWs) throw new Error('no debugger');
const ws = new WebSocket(browserWs);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let seq = 0; const pending = new Map(); const events = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); }
  else if (m.method) { const list = events.get(m.method); if (list?.length) list.shift()(m.params); }
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const once = (method) => new Promise((resolve) => { const list = events.get(method) ?? []; list.push(resolve); events.set(method, list); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const cmd = (m, p) => send(m, p, sessionId);
const evalJS = async (expression) => { const r = await cmd('Runtime.evaluate', { expression, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'eval'); return r.result.value; };
const navigate = async () => { const loaded = once('Page.loadEventFired'); await cmd('Page.navigate', { url: `file:///${ROOT.replace(/\\/g, '/')}/profile.html` }); await loaded; await sleep(700); };
const capture = async (name) => {
  await evalJS(`document.querySelector('.profile-container').scrollIntoView({ block: 'center' })`);
  await sleep(200);
  const rect = await evalJS(`(() => { const r = document.querySelector('.profile-container').getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y, width: r.width, height: r.height }); })()`);
  const r = JSON.parse(rect);
  const shot = await cmd('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, r.x), y: Math.max(0, r.y), width: r.width, height: r.height, scale: 1 }, captureBeyondViewport: true });
  await writeFile(path.join(ROOT, '.audit', name), Buffer.from(shot.data, 'base64'));
};
await cmd('Page.enable'); await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await navigate();
await evalJS(`localStorage.removeItem('nyxora:user'); location.reload();`);
await sleep(900);
await capture('profile-login-card.png');
await evalJS(`document.getElementById('showRegister').click()`);
await sleep(350);
await capture('profile-register-card.png');
const reg = await evalJS(`(() => { const r = document.getElementById('registerBox'); const c = r.querySelector('canvas'); const i = r.querySelector('#regCaptcha'); return JSON.stringify({ visible: !r.classList.contains('hidden'), width: Math.round(r.getBoundingClientRect().width), canvasHeight: Math.round(c.getBoundingClientRect().height), inputWidth: Math.round(i.getBoundingClientRect().width) }); })()`);
console.log('REGISTER', reg);
await evalJS(`localStorage.setItem('nyxora:user', JSON.stringify({ id: 1, firstName: 'Анна', lastName: 'Петрова', email: 'anna@example.ru', isAdmin: false })); location.reload();`);
await sleep(900);
await capture('profile-account-card.png');
const acc = await evalJS(`(() => { const b = document.getElementById('userProfile'); return JSON.stringify({ visible: !b.classList.contains('hidden'), name: document.getElementById('userName').textContent, cards: b.querySelectorAll('.profile-link-card').length }); })()`);
console.log('ACCOUNT', acc);
ws.close(); child.kill(); await sleep(200);
