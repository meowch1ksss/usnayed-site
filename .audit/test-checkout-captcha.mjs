import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9348;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(process.env.TEMP || '.', `checkout-test-${Date.now()}`)}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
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
  window.__captchaChars = [];
  window.__orderCalls = [];
  const origFill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function(text, x, y) {
    if (this.canvas && this.canvas.id === 'checkoutCaptchaCanvas') window.__captchaChars.push(String(text));
    return origFill.apply(this, arguments);
  };
  const origFetch = window.fetch.bind(window);
  window.fetch = (url, opts) => {
    if (String(url).includes('/api/orders') && opts && opts.method === 'POST') {
      window.__orderCalls.push(JSON.parse(opts.body));
      return Promise.resolve(new Response(JSON.stringify({ ok: true, id: 1 }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return origFetch(url, opts).catch(() => new Response('{}', { status: 503 }));
  };
  try {
    localStorage.setItem('nyxora:cart', JSON.stringify([{ id: '1001', qty: 2 }, { id: '105', qty: 1 }]));
    localStorage.removeItem('nyxora:user');
    localStorage.removeItem('nyxora:token');
  } catch (e) {}
` });
const loaded = once('Page.loadEventFired');
await cmd('Page.navigate', { url: `file:///${ROOT.replace(/\\/g, '/')}/checkout.html` });
await loaded; await sleep(900);
const weight = await ev(`document.getElementById('totalWeight')?.textContent`);
const captcha = await ev(`JSON.stringify({ canvas: !!document.getElementById('checkoutCaptchaCanvas'), input: !!document.getElementById('checkoutCaptcha'), hint: document.querySelector('.checkout-captcha-hint')?.textContent.trim(), code: window.__captchaChars.slice(-5).join('') })`);
// Заполняем обязательные поля и проверяем неверную капчу
await ev(`(() => {
  document.querySelector('input[name="fullName"]').value = 'Иван Иванов';
  document.querySelector('input[name="email"]').value = 'ivan@example.ru';
  document.querySelector('input[name="phone"]').value = '+7 900 000-00-00';
  document.getElementById('deliveryTimeInput').value = '01.01.2027 12:00';
  document.getElementById('cityInput').value = 'rostov';
  document.querySelector('#cityDropdown .selected-text').textContent = 'Ростов-на-Дону';
  document.getElementById('checkoutConsent').checked = true;
  document.getElementById('checkoutCaptcha').value = 'WRONG';
  document.getElementById('checkoutForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
})()`);
await sleep(250);
const bad = await ev(`JSON.stringify({ orderCalls: window.__orderCalls.length, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent.trim()).slice(-1)[0], input: document.getElementById('checkoutCaptcha').value, code: window.__captchaChars.slice(-5).join('') })`);
const code = await ev(`window.__captchaChars.slice(-5).join('')`);
await ev(`(() => { document.getElementById('checkoutCaptcha').value = ${JSON.stringify('')} || ${JSON.stringify('')}; document.getElementById('checkoutCaptcha').value = ${JSON.stringify('')}; })()`);
await ev(`(() => {
  document.getElementById('checkoutCaptcha').value = window.__captchaChars.slice(-5).join('');
  document.getElementById('checkoutForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
})()`);
await sleep(600);
const good = await ev(`JSON.stringify({ orderCalls: window.__orderCalls.length, weight: window.__orderCalls[0]?.weight, total: window.__orderCalls[0]?.total, success: [...document.querySelectorAll('.toast')].map(t => t.textContent.trim()).slice(-1)[0] })`);
const shot = await cmd('Page.captureScreenshot', { format: 'png' });
await writeFile(path.join(ROOT, '.audit', 'checkout-captcha.png'), Buffer.from(shot.data, 'base64'));
console.log('WEIGHT', weight);
console.log('CAPTCHA', captcha);
console.log('BAD', bad);
console.log('GOOD', good);
ws.close(); child.kill(); await sleep(200);
