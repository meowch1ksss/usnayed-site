import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9342;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(process.env.TEMP || '.', `skip-smooth-${Date.now()}`)}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore', windowsHide: true });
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
await loaded; await sleep(1200);

const setup = await cmd('Runtime.evaluate', { expression: `(() => {
  const skip = document.querySelector('.cook3d__skip');
  const menu = document.getElementById('menu');
  window.scrollTo({ top: skip.getBoundingClientRect().top + window.scrollY - 250, behavior: 'instant' });
  return JSON.stringify({
    htmlScrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
    skipHref: skip.getAttribute('href'),
    beforeY: Math.round(window.scrollY),
    menuTop: Math.round(menu.getBoundingClientRect().top + window.scrollY)
  });
})()`, returnByValue: true });
console.log('SETUP', setup.result.value);
await sleep(300);
await cmd('Runtime.evaluate', { expression: `document.querySelector('.cook3d__skip').click()` });
const samples = [];
for (let i = 0; i < 16; i++) {
  await sleep(50);
  const res = await cmd('Runtime.evaluate', { expression: `JSON.stringify({ y: Math.round(window.scrollY), hash: location.hash })`, returnByValue: true });
  samples.push(JSON.parse(res.result.value));
}
console.log('SAMPLES', JSON.stringify(samples));
const end = await cmd('Runtime.evaluate', { expression: `(() => { const m = document.getElementById('menu').getBoundingClientRect(); return JSON.stringify({ y: Math.round(window.scrollY), menuTopViewport: Math.round(m.top), hash: location.hash }); })()`, returnByValue: true });
console.log('END', end.result.value);
ws.close(); child.kill(); await sleep(200);
