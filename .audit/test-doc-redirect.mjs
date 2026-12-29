import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9340;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(process.env.TEMP || '.', `doc-redirect-${Date.now()}`)}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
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
await cmd('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const loaded = once('Page.loadEventFired');
await cmd('Page.navigate', { url: `file:///${ROOT.replace(/\\/g, '/')}/index.html` });
await loaded; await sleep(1200);
const env = await cmd('Runtime.evaluate', { expression: `JSON.stringify({ toast: typeof window.showToast, store: typeof window.Store, productCard: typeof window.ProductCard, scripts: [...document.scripts].map(s => s.src).filter(s => s.includes('site.js')) })`, returnByValue: true });
console.log('env:', env.result.value);
const dbg = await cmd('Runtime.evaluate', { expression: `(() => { const a = document.querySelector('.ft-policy'); const u = a ? new URL(a.href, location.href) : null; const sc = document.querySelector('script[src*="site.js"]'); return JSON.stringify({ href: a && a.href, urlOrigin: u && u.origin, locOrigin: location.origin, urlProto: u && u.protocol, locProto: location.protocol, script: sc && sc.src, resources: performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('site.js')) }); })()`, returnByValue: true });
console.log('debug:', dbg.result.value);
const click = await cmd('Runtime.evaluate', { expression: `(() => { const a = document.querySelector('.ft-policy'); if (!a) return 'no link'; window.__clickInfo = null; document.addEventListener('click', (e) => { window.__clickInfo = { button: e.button, defaultPrevented: e.defaultPrevented, target: e.target.tagName }; }, { capture: true, once: true }); a.click(); return 'clicked'; })()`, returnByValue: true });
console.log('click:', click.result.value);
const clickInfo = await cmd('Runtime.evaluate', { expression: `JSON.stringify(window.__clickInfo)`, returnByValue: true });
console.log('clickInfo:', clickInfo.result.value);
await sleep(250);
const state = await cmd('Runtime.evaluate', { expression: `JSON.stringify({ doc: document.getElementById('docRedirect')?.dataset.doc, visible: document.getElementById('docRedirect')?.classList.contains('is-visible'), text: document.querySelector('#docRedirect .doc-redirect__text')?.textContent.trim(), label: document.querySelector('#docRedirect [data-doc-label]')?.textContent.trim() })`, returnByValue: true });
console.log('overlay:', state.result.value);
const shot = await cmd('Page.captureScreenshot', { format: 'png' });
await writeFile(path.join(ROOT, '.audit', 'doc-redirect.png'), Buffer.from(shot.data, 'base64'));
await sleep(1050);
const after = await cmd('Runtime.evaluate', { expression: `JSON.stringify({ path: location.pathname.split('/').pop(), title: document.title })`, returnByValue: true });
console.log('after:', after.result.value);
ws.close(); child.kill(); await sleep(200);
