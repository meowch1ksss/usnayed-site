/**
 * Отправка URL сайта в IndexNow (Яндекс, Bing и другие партнёры протокола).
 * Ключ лежит в корне сайта файлом <32 hex>.txt; после публикации ключ и
 * страницы отправляются в API.
 *
 *   node tools/indexnow.mjs
 *   node tools/indexnow.mjs --wait 60
 */
import fs from 'node:fs';

const SITE = 'https://usnayed-site.pages.dev';
const HOST = 'usnayed-site.pages.dev';
const ENDPOINTS = [
  'https://yandex.com/indexnow',
  'https://api.indexnow.org/indexnow',
];

const args = process.argv.slice(2);
const waitIndex = args.indexOf('--wait');
const waitSeconds = waitIndex !== -1 ? Math.max(0, Number(args[waitIndex + 1]) || 30) : 0;

const keyFile = fs.readdirSync('.').find((name) => /^[a-f0-9]{32}\.txt$/.test(name));
if (!keyFile) {
  console.error('Не найден ключ IndexNow: добавьте в корень файл из 32 hex-символов с расширением .txt');
  process.exit(1);
}
const key = fs.readFileSync(keyFile, 'utf8').trim();
const keyLocation = `${SITE}/${keyFile}`;

const sitemap = fs.readFileSync('sitemap.xml', 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
if (!urls.length) {
  console.error('В sitemap.xml не нашлось URL');
  process.exit(1);
}

async function keyIsLive() {
  try {
    const res = await fetch(`${keyLocation}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const body = (await res.text()).trim();
    return body === key;
  } catch {
    return false;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let live = await keyIsLive();
if (!live && waitSeconds > 0) {
  const started = Date.now();
  console.log(`Ожидаю публикацию ${keyLocation} (до ${waitSeconds} сек.)...`);
  while (!live && Date.now() - started < waitSeconds * 1000) {
    await sleep(3000);
    live = await keyIsLive();
  }
}

if (!live) {
  console.error(`Ключ ещё не доступен: ${keyLocation}`);
  console.error(`Опубликуйте файл ${keyFile} в корне сайта и повторите: node tools/indexnow.mjs`);
  process.exit(2);
}

console.log(`Ключ доступен: ${keyLocation}`);
console.log(`URL для отправки: ${urls.length}`);

const payload = {
  host: HOST,
  key,
  keyLocation,
  urlList: urls,
};

let sent = 0;
for (const endpoint of ENDPOINTS) {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const text = await res.text().catch(() => '');
    console.log(`${endpoint} → HTTP ${res.status}${text ? ` ${text.slice(0, 200)}` : ''}`);
    if (res.ok || res.status === 202) sent += 1;
    if (res.status === 202) {
      console.log('Ключ принят и ожидает проверки. Повторите отправку через несколько минут.');
    }
  } catch (error) {
    console.error(`${endpoint} → ошибка: ${error.message}`);
  }
}

if (!sent) {
  console.error('Ни один сервис не принял запрос. Проверьте доступность ключа и повторите позже.');
  process.exitCode = 1;
}
