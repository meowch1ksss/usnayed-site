import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9343;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(process.env.TEMP || '.', `features-test-${Date.now()}`)}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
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
const evalJS = async (expression) => {
  const r = await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'evaluate failed');
  return r.result.value;
};
const navigate = async (file) => {
  const loaded = once('Page.loadEventFired');
  await cmd('Page.navigate', { url: `file:///${ROOT.replace(/\\/g, '/')}/${file}` });
  await loaded;
  await sleep(900);
};
const screenshot = async (name, selector) => {
  if (selector) {
    const rect = await evalJS(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return JSON.stringify({x:r.x,y:r.y,width:r.width,height:r.height}); })()`);
    if (rect) {
      const r = JSON.parse(rect);
      const shot = await cmd('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 }, captureBeyondViewport: true });
      await writeFile(path.join(ROOT, '.audit', name), Buffer.from(shot.data, 'base64'));
      return;
    }
  }
  const shot = await cmd('Page.captureScreenshot', { format: 'png' });
  await writeFile(path.join(ROOT, '.audit', name), Buffer.from(shot.data, 'base64'));
};

await cmd('Page.enable');
await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

// 1) Быстрый просмотр на странице меню
await navigate('menu.html');
await evalJS(`localStorage.removeItem('nyxora:cart'); localStorage.setItem('currentCategory', 'Обеды в офис');`);
await navigate('menu.html');
const qvBefore = await evalJS(`(() => { const card = document.querySelector('.product-card'); const img = card?.querySelector('.product-image-wrap'); return JSON.stringify({ cards: document.querySelectorAll('.product-card').length, hasTrigger: Boolean(img?.dataset.quickView) }); })()`);
await evalJS(`document.querySelector('.product-image-wrap').click()`);
await sleep(350);
const qvOpen = await evalJS(`(() => { const qv = document.getElementById('quickView'); return JSON.stringify({ open: qv && !qv.hidden && qv.classList.contains('open'), title: document.getElementById('quickViewTitle')?.textContent, price: document.getElementById('quickViewPrice')?.textContent, actionHtml: document.getElementById('quickViewAction')?.innerHTML.includes('add-cart') }); })()`);
await screenshot('quick-view-desktop.png', '.quick-view__panel');
await evalJS(`document.querySelector('#quickViewAction [data-action="add"]').click()`);
await sleep(200);
const qvAfterAdd = await evalJS(`(() => { const card = document.querySelector('.product-card'); const id = card?.dataset.cardId; return JSON.stringify({ qty: Store.getCartQty(id), badge: document.getElementById('cart-count')?.textContent, qvQty: document.querySelector('#quickViewAction .qty-input')?.value }); })()`);
await evalJS(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
await sleep(300);
const qvClosed = await evalJS(`(() => { const qv = document.getElementById('quickView'); return JSON.stringify({ hidden: qv?.hidden, open: qv?.classList.contains('open') }); })()`);
console.log('QUICKVIEW_BEFORE', qvBefore);
console.log('QUICKVIEW_OPEN', qvOpen);
console.log('QUICKVIEW_AFTER_ADD', qvAfterAdd);
console.log('QUICKVIEW_CLOSED', qvClosed);

// 2) Кабинет юрлица с тестовым заказом
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `
  (() => {
    const mockOrder = {
      number: 'ORD-123456', date: new Date().toISOString(), total: 555,
      deliveryTime: '31.12.2026 12:00', name: 'ООО «Ромашка»', city: 'Ростов-на-Дону',
      payerType: 'Юр. лицо', paymentMethod: 'bank',
      items: [
        { id: 1001, name: 'Борщ Сибирский с фрикадельками', qty: 2, price: 100 },
        { id: 1002, name: 'Суп-лапша куриная по-домашнему', qty: 1, price: 100 },
        { id: 1007, name: 'Плов из говядины', qty: 1, price: 255 }
      ],
      companyData: { legalAddress: 'Москва, ул. Тестовая, 1', inn: '7701234567', kpp: '770101001' }
    };
    const origFetch = window.fetch.bind(window);
    window.fetch = (url, opts) => {
      if (String(url).includes('/api/orders')) {
        return Promise.resolve(new Response(JSON.stringify([mockOrder]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      return origFetch(url, opts);
    };
    try {
      localStorage.setItem('nyxora:user', JSON.stringify({ id: 7, email: 'org@example.ru', firstName: 'Анна', lastName: 'Петрова' }));
      localStorage.setItem('usnayed:org-profile', JSON.stringify({
        companyName: 'ООО «Ромашка»', inn: '7701234567', kpp: '770101001',
        legalAddress: 'Москва, ул. Тестовая, 1', deliveryAddress: 'Ростов-на-Дону, ул. Офисная, 5',
        contactPerson: 'Анна Петрова', phone: '+7 900 000-00-00', email: 'org@example.ru'
      }));
    } catch (e) {}
  })();
` });
await navigate('org-account.html');
await sleep(900);
const orgState = await evalJS(`(() => {
  const form = document.getElementById('orgAccountForm');
  return JSON.stringify({
    title: document.title,
    company: form?.elements.companyName?.value,
    status: document.getElementById('orgAccountStatus')?.textContent,
    orders: document.getElementById('orgOrdersCount')?.textContent,
    sum: document.getElementById('orgOrdersSum')?.textContent,
    cards: document.querySelectorAll('.org-order-card').length
  });
})()`);
await screenshot('org-account-desktop.png', '.org-account-layout');
await evalJS(`document.querySelector('.org-order-card')?.setAttribute('open', ''); document.querySelector('[data-org-invoice]')?.click();`);
await sleep(300);
const invoiceState = await evalJS(`(() => { const m = document.getElementById('orgInvoiceModal'); return JSON.stringify({ open: m && !m.hidden && m.classList.contains('open'), text: document.getElementById('orgInvoiceDoc')?.textContent.replace(/\\s+/g, ' ').slice(0, 240), hasCompany: document.getElementById('orgInvoiceDoc')?.textContent.includes('ООО «Ромашка»'), hasTotal: document.getElementById('orgInvoiceDoc')?.textContent.includes('555') }); })()`);
await screenshot('org-account-invoice.png', '.org-invoice__panel');
await evalJS(`document.querySelector('[data-invoice-close]')?.click()`);
await sleep(250);

// 3) Повторный заказ в один клик
const reorderState = await evalJS(`(() => {
  Store.clearCart();
  const ok = Reorder.repeat({ items: [{ id: 1001, qty: 2 }, { id: 'unknown', qty: 1 }] }, { redirect: false });
  return JSON.stringify({ ok, cart: Store.getCart(), badge: document.getElementById('cart-count')?.textContent });
})()`);
console.log('ORG_STATE', orgState);
console.log('INVOICE_STATE', invoiceState);
console.log('REORDER_STATE', reorderState);

// 4) Мобильный вид кабинета
await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await sleep(200);
await evalJS(`window.scrollTo(0, 0)`);
await sleep(150);
const shotMobile = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
await writeFile(path.join(ROOT, '.audit', 'org-account-mobile.png'), Buffer.from(shotMobile.data, 'base64'));

ws.close(); child.kill(); await sleep(200);
