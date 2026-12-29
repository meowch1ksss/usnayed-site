import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9341;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(process.env.TEMP || '.', `search-test-${Date.now()}`)}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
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
await cmd('Page.enable'); await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
const loaded = once('Page.loadEventFired');
await cmd('Page.navigate', { url: `file:///${ROOT.replace(/\\/g, '/')}/index.html` });
await loaded; await sleep(1100);
await cmd('Runtime.evaluate', { expression: `(() => { const input = document.getElementById('search-input'); input.focus(); input.value = 'борщ'; input.dispatchEvent(new Event('input', { bubbles: true })); })()` });
await sleep(500);
const state = await cmd('Runtime.evaluate', { expression: `(() => { const d = document.querySelector('.search-dropdown'); const r = d.getBoundingClientRect(); const n = d.querySelector('.search-result-name'); return JSON.stringify({ hidden: d.classList.contains('hidden'), width: Math.round(r.width), height: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), items: d.querySelectorAll('.search-result-item').length, nameWidth: n ? Math.round(n.getBoundingClientRect().width) : 0, text: n ? n.textContent : '' }); })()`, returnByValue: true });
console.log(state.result.value);
const shot = await cmd('Page.captureScreenshot', { format: 'png' });
await writeFile(path.join(ROOT, '.audit', 'search-wide.png'), Buffer.from(shot.data, 'base64'));
ws.close(); child.kill(); await sleep(200);
