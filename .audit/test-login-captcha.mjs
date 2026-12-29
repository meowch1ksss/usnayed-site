import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9347;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(process.env.TEMP || '.', `login-captcha-${Date.now()}`)}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
let browserWs;
for (let i = 0; i < 100; i++) { try { const res = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (res.ok) { browserWs = (await res.json()).webSocketDebuggerUrl; break; } } catch {} await sleep(150); }
const ws = new WebSocket(browserWs);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let seq = 0; const pending = new Map(); const events = new Map();
ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } else if (m.method) { const list = events.get(m.method); if (list?.length) list.shift()(m.params); } });
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const once = (method) => new Promise(resolve => { const list = events.get(method) ?? []; list.push(resolve); events.set(method, list); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const cmd = (m, p) => send(m, p, sessionId);
const ev = async (expression) => { const r = await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'eval'); return r.result.value; };
await cmd('Page.enable'); await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__loginCalls = 0;
  window.__loginChars = [];
  const origFill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function(text, x, y) {
    if (this.canvas && this.canvas.id === 'loginCaptchaCanvas') window.__loginChars.push(String(text));
    return origFill.apply(this, arguments);
  };
  const origFetch = window.fetch.bind(window);
  window.fetch = (url, opts) => {
    if (String(url).includes('/api/login')) {
      window.__loginCalls++;
      return Promise.resolve(new Response(JSON.stringify({ token: 'test-token', user: { id: 1, email: 'anna@example.ru', firstName: 'Анна', lastName: 'Петрова', isAdmin: false } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return origFetch(url, opts);
  };
  try { localStorage.removeItem('nyxora:user'); localStorage.removeItem('nyxora:token'); } catch (e) {}
` });
const loaded = once('Page.loadEventFired');
await cmd('Page.navigate', { url: `file:///${ROOT.replace(/\\/g, '/')}/profile.html` });
await loaded; await sleep(900);
const init = await ev(`JSON.stringify({ canvas: !!document.getElementById('loginCaptchaCanvas'), input: !!document.getElementById('loginCaptcha'), hint: document.querySelector('#loginBox .captcha-hint')?.textContent.trim(), codeLen: window.__loginChars.slice(-5).join('').length })`);
await ev(`(() => { const c = document.getElementById('loginCaptcha'); c.value = 'test'; document.getElementById('loginCaptchaCanvas').click(); return c.value; })()`);
const cleared = await ev(`document.getElementById('loginCaptcha').value`);
await ev(`(() => { document.getElementById('loginEmail').value = 'anna@example.ru'; document.getElementById('loginPassword').value = 'secret123'; document.getElementById('loginCaptcha').value = 'WRONG'; document.getElementById('loginForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); })()`);
await sleep(250);
const bad = await ev(`JSON.stringify({ calls: window.__loginCalls, toast: [...document.querySelectorAll('#toast-container .toast, .toast')].map(t => t.textContent.trim()).slice(-1)[0], input: document.getElementById('loginCaptcha').value })`);
const code = await ev(`window.__loginChars.slice(-5).join('')`);
await ev(`(() => { document.getElementById('loginCaptcha').value = ${JSON.stringify('')}; document.getElementById('loginCaptcha').value = ${JSON.stringify('')} || ''; })()`);
await ev(`(() => { document.getElementById('loginEmail').value = 'anna@example.ru'; document.getElementById('loginPassword').value = 'secret123'; document.getElementById('loginCaptcha').value = ${JSON.stringify('')} || window.__loginChars.slice(-5).join(''); document.getElementById('loginForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); })()`);
await sleep(400);
const good = await ev(`JSON.stringify({ calls: window.__loginCalls, stored: JSON.parse(localStorage.getItem('nyxora:user') || 'null')?.email, profileVisible: !document.getElementById('userProfile').classList.contains('hidden') })`);
const shot = await cmd('Page.captureScreenshot', { format: 'png' });
await writeFile(path.join(ROOT, '.audit', 'login-captcha.png'), Buffer.from(shot.data, 'base64'));
console.log('INIT', init);
console.log('CLEARED', cleared);
console.log('BAD', bad);
console.log('GOOD', good);
ws.close(); child.kill(); await sleep(200);
