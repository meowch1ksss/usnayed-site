import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://usnayed-site.pages.dev';
const issues = [];
const warnings = [];
const ok = [];

const htmlFiles = fs.readdirSync('.').filter((f) => f.endsWith('.html')).sort();
const publicPages = [];
const allPages = [];

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const head = (html.match(/<head>([\s\S]*?)<\/head>/i) || [])[1] || '';
  const title = (head.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  const desc = (head.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const canonical = (head.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || '';
  const robots = (head.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || '';
  const lang = /<html[^>]*\blang="ru"/i.test(html);
  const h1s = [...html.matchAll(/<h1\b[^>]*>/gi)].length;
  const jsonLdBlocks = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const noindex = /noindex/i.test(robots);
  const isError = /^(403|404|500|maintenance)\.html$/.test(file);
  const isService = /^admin/.test(file);
  const expectedPath = file === 'index.html' ? '/' : '/' + file.replace(/\.html$/, '');

  if (!title) issues.push(`${file}: нет <title>`);
  else if (title.length > 75) warnings.push(`${file}: title ${title.length} симв.`);
  if (!desc && !isError && !isService) issues.push(`${file}: нет description`);
  if (desc && desc.length > 175) warnings.push(`${file}: description ${desc.length} симв.`);
  if (!canonical && !isError && !isService) warnings.push(`${file}: нет canonical`);
  if (canonical && !canonical.startsWith(SITE)) issues.push(`${file}: canonical не на ${SITE}`);
  if (canonical && canonical !== SITE + expectedPath) issues.push(`${file}: canonical не совпадает с URL страницы (${canonical})`);
  if (!lang) issues.push(`${file}: не указан lang="ru"`);
  if (h1s !== 1 && !isService) warnings.push(`${file}: <h1> найден ${h1s} раз`);
  if (!noindex && !isError && !isService) publicPages.push({ file, canonical });

  const og = ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].filter((p) => head.includes(`property="${p}"`));
  if (!isError && !isService && og.length < 5) issues.push(`${file}: неполный Open Graph (${og.join(', ')})`);
  const tw = ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'].filter((p) => head.includes(`name="${p}"`));
  if (!isError && !isService && tw.length < 4) warnings.push(`${file}: неполный Twitter Card`);

  for (const block of jsonLdBlocks) {
    try {
      const data = JSON.parse(block);
      const types = (data['@graph'] || [data]).map((node) => node['@type']).filter(Boolean);
      ok.push(`${file}: JSON-LD ${types.join(', ')}`);
    } catch (error) {
      issues.push(`${file}: некорректный JSON-LD (${error.message})`);
    }
  }

  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)];
  const noAlt = imgs.filter((m) => !/\balt=/.test(m[0])).length;
  if (noAlt) warnings.push(`${file}: изображений без alt — ${noAlt}`);
  allPages.push({ file, title, desc, robots, isError });
}

const sitemap = fs.existsSync('sitemap.xml') ? fs.readFileSync('sitemap.xml', 'utf8') : '';
const robotsTxt = fs.existsSync('robots.txt') ? fs.readFileSync('robots.txt', 'utf8') : '';

if (!sitemap) issues.push('нет sitemap.xml');
if (!robotsTxt) issues.push('нет robots.txt');
if (!robotsTxt.includes('Sitemap: https://usnayed-site.pages.dev/sitemap.xml')) issues.push('robots.txt не ссылается на sitemap');

for (const page of publicPages) {
  const urlPath = page.file === 'index.html' ? '/' : '/' + page.file.replace(/\.html$/, '');
  if (!sitemap.includes(`<loc>${SITE}${urlPath}</loc>`)) issues.push(`${page.file}: публичная страница отсутствует в sitemap.xml`);
}

for (const [label, file] of [['og-image', 'images/og-image.png'], ['icon-512', 'images/icon-512.png']]) {
  if (!fs.existsSync(file)) warnings.push(`нет файла ${label}: ${file}`);
}

console.log(`SEO-аудит: проверено HTML-страниц — ${allPages.length}`);
console.log(`Публичных страниц для индексации: ${publicPages.length}`);
console.log(`JSON-LD блоков: ${ok.length}`);
if (ok.length) console.log(ok.map((x) => `  ✓ ${x}`).join('\n'));
if (warnings.length) {
  console.log(`\nПредупреждения (${warnings.length}):`);
  console.log(warnings.map((x) => `  ! ${x}`).join('\n'));
}
if (issues.length) {
  console.log(`\nОшибки (${issues.length}):`);
  console.log(issues.map((x) => `  ✗ ${x}`).join('\n'));
} else {
  console.log('\nОшибок не найдено.');
}
process.exitCode = issues.length ? 1 : 0;
