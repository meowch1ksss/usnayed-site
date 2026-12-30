/**
 * Полная SEO-разметка сайта: title, description, canonical, robots,
 * Open Graph, Twitter, иконки, геометки, JSON-LD (Restaurant, WebSite,
 * WebPage, BreadcrumbList, FAQPage, Menu, Service), sitemap.xml и robots.txt.
 *
 * Скрипт идемпотентный: старые SEO-теги удаляются и вставляются заново.
 *   node tools/build-seo.mjs
 */
import fs from 'node:fs';
import vm from 'node:vm';

const SITE = 'https://usnayed-site.pages.dev';
const OG_IMAGE = `${SITE}/images/og-image.png`;
const OG_ALT = 'У нас обед — доставка обедов в офисы Ростова-на-Дону';
const THEME_COLOR = '#120d0a';

const PAGES = {
  'index.html': {
    title: 'У нас обед — доставка обедов в офис в Ростове-на-Дону',
    desc: 'Домашние обеды с доставкой в офисы Ростова-на-Дону, Аксая и Батайска. Комплексные обеды, завтраки и банкеты. Заказ до 13:30 — привезём к обеду.',
    url: '/',
    priority: '1.0',
    changefreq: 'weekly',
    preload: 'images/site/categories/breakfasts.webp',
    schemaType: 'WebPage',
  },
  'menu.html': {
    title: 'Меню столовой «У нас обед» — завтраки и обеды в офис',
    desc: 'Меню столовой «У нас обед»: завтраки, обеды в офис, комплексные обеды и банкеты. Состав, вес и цены блюд на каждый день недели.',
    url: '/menu',
    priority: '0.9',
    changefreq: 'daily',
    schemaType: 'CollectionPage',
  },
  'delivery.html': {
    title: 'Доставка и оплата обедов в офис — У нас обед',
    desc: 'Доставка и оплата обедов в офисы Ростова-на-Дону, Аксая и Батайска: зоны, сроки, способы оплаты. Приём заказов до 13:30 следующего дня.',
    url: '/delivery',
    priority: '0.8',
    changefreq: 'monthly',
    schemaType: 'WebPage',
    service: 'delivery',
  },
  'organizations.html': {
    title: 'Обеды для организаций и офисов — У нас обед',
    desc: 'Питание для организаций: комплексные обеды в офис, банкеты и фуршеты в Ростове-на-Дону. Подбор меню и расчёт стоимости для коллектива.',
    url: '/organizations',
    priority: '0.8',
    changefreq: 'monthly',
    schemaType: 'WebPage',
    service: 'organizations',
  },
  'about.html': {
    title: 'О компании «У нас обед» — домашняя столовая в Батайске',
    desc: 'О компании «У нас обед»: домашняя столовая в Батайске, доставка обедов в офисы Ростова-на-Дону. Свежие продукты и меню на каждый день.',
    url: '/about',
    priority: '0.6',
    changefreq: 'monthly',
    schemaType: 'AboutPage',
  },
  'contacts.html': {
    title: 'Контакты столовой «У нас обед» — Батайск, Ростов-на-Дону',
    desc: 'Контакты «У нас обед»: Батайск, Производственная ул., 8. Телефоны 8 (918) 564-72-12 и 8 (863) 311-32-12. Работаем Пн–Пт 8:30–15:00.',
    url: '/contacts',
    priority: '0.6',
    changefreq: 'monthly',
    schemaType: 'ContactPage',
  },
  'licenses.html': {
    title: 'Лицензии и правовая информация — У нас обед',
    desc: 'Лицензии и правовая информация сайта «У нас обед»: разрешения на шрифты и материалы, документы PDF и перечень сторонних сервисов.',
    url: '/licenses',
    priority: '0.4',
    changefreq: 'monthly',
    schemaType: 'WebPage',
  },
  'documents.html': {
    title: 'Документы — У нас обед',
    desc: 'Документы сайта «У нас обед»: условия пользования, согласие на обработку персональных данных, договор для организаций, разрешения и лицензии.',
    url: '/documents',
    priority: '0.4',
    changefreq: 'monthly',
    schemaType: 'WebPage',
  },
  'privacy.html': {
    title: 'Политика конфиденциальности — У нас обед',
    desc: 'Политика конфиденциальности сайта «У нас обед»: какие персональные данные собираются при заказе, с какой целью и как они защищаются.',
    url: '/privacy',
    priority: '0.3',
    changefreq: 'yearly',
    schemaType: 'WebPage',
  },
  'cookies.html': {
    title: 'Cookie — что это и как мы их используем | У нас обед',
    desc: 'Простое объяснение cookie и localStorage на сайте столовой «У нас обед»: какие данные хранятся в браузере и зачем они нужны.',
    url: '/cookies',
    priority: '0.3',
    changefreq: 'yearly',
    schemaType: 'WebPage',
  },
  'cart.html': {
    title: 'Корзина — У нас обед',
    desc: 'Корзина заказа «У нас обед»: проверьте состав и количество блюд, итоговую сумму и переходите к оформлению доставки в офис.',
    url: '/cart',
    robots: 'noindex, follow',
  },
  'checkout.html': {
    title: 'Оформление заказа — У нас обед',
    desc: 'Оформление заказа «У нас обед»: укажите контактные данные и удобное время доставки обедов в офис Ростова-на-Дону.',
    url: '/checkout',
    robots: 'noindex, follow',
  },
  'orders.html': {
    title: 'Мои заказы — У нас обед',
    desc: 'История заказов «У нас обед»: состав, суммы и статусы ваших обедов, повторный заказ в один клик.',
    url: '/orders',
    robots: 'noindex, follow',
  },
  'favorites.html': {
    title: 'Избранное — У нас обед',
    desc: 'Избранные блюда «У нас обед»: сохраняйте понравившиеся обеды, чтобы заказать их снова в пару кликов.',
    url: '/favorites',
    robots: 'noindex, follow',
  },
  'profile.html': {
    title: 'Профиль — У нас обед',
    desc: 'Личный кабинет «У нас обед»: контактные данные, адреса доставки и настройки профиля.',
    url: '/profile',
    robots: 'noindex, follow',
  },
  'org-account.html': {
    title: 'Кабинет юрлица — У нас обед',
    desc: 'Кабинет юрлица «У нас обед»: реквизиты организации, история заказов, счёт на оплату и повторный заказ обедов в офис.',
    url: '/org-account',
    robots: 'noindex, follow',
  },
  'admin.html': {
    title: 'Админ-панель — У нас обед',
    desc: 'Служебная страница администратора сайта «У нас обед».',
    url: '/admin',
    robots: 'noindex, nofollow',
  },
};

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/"/g, '&quot;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

const decode = (s) => String(s ?? '')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&laquo;/g, '«')
  .replace(/&raquo;/g, '»')
  .replace(/&mdash;/g, '—')
  .replace(/&ndash;/g, '–')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function loadProducts() {
  try {
    const code = fs.readFileSync('js/data.js', 'utf8') + '\n;globalThis.__seoData = window.LUNCH_DATA;';
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(code, ctx);
    const products = ctx.__seoData?.products;
    return Array.isArray(products) ? products : [];
  } catch (error) {
    console.warn('Не удалось прочитать js/data.js:', error.message);
    return [];
  }
}

function loadFaq() {
  try {
    const html = fs.readFileSync('index.html', 'utf8');
    const start = html.indexOf('id="faq"');
    if (start === -1) return [];
    const section = html.slice(start, html.indexOf('</section>', start));
    const matches = [...section.matchAll(/<button class="faq-question">([\s\S]*?)<\/button>[\s\S]*?<div class="faq-answer-content">([\s\S]*?)<\/div>/g)];
    return matches.map((m) => ({ q: decode(m[1]), a: decode(m[2]) })).filter((item) => item.q && item.a);
  } catch {
    return [];
  }
}

const products = loadProducts();
const faq = loadFaq();

const RESTAURANT = {
  '@type': 'Restaurant',
  '@id': `${SITE}/#restaurant`,
  name: 'У нас обед',
  alternateName: 'Столовая «У нас обед»',
  legalName: 'ООО «У нас обед»',
  description: 'Домашняя столовая в Батайске: комплексные обеды, завтраки и банкеты с доставкой в офисы Ростова-на-Дону, Аксая и Батайска.',
  url: `${SITE}/`,
  image: OG_IMAGE,
  logo: fs.existsSync('images/icon-512.png') ? `${SITE}/images/icon-512.png` : OG_IMAGE,
  telephone: '+7-918-564-72-12',
  email: 'kolibri831@yandex.ru',
  priceRange: '₽₽',
  servesCuisine: ['Русская', 'Домашняя кухня'],
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Производственная ул., 8',
    addressLocality: 'Батайск',
    addressRegion: 'Ростовская область',
    addressCountry: 'RU',
  },
  geo: { '@type': 'GeoCoordinates', latitude: 47.1367, longitude: 39.7536 },
  openingHoursSpecification: [{
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    opens: '08:30',
    closes: '15:00',
  }],
  areaServed: [
    { '@type': 'City', name: 'Ростов-на-Дону' },
    { '@type': 'City', name: 'Батайск' },
    { '@type': 'City', name: 'Аксай' },
  ],
  contactPoint: [
    { '@type': 'ContactPoint', telephone: '+7-918-564-72-12', contactType: 'customer service', areaServed: 'RU', availableLanguage: 'ru' },
    { '@type': 'ContactPoint', telephone: '+7-863-311-32-12', contactType: 'customer service', areaServed: 'RU', availableLanguage: 'ru' },
  ],
  hasMenu: `${SITE}/menu`,
};

const WEBSITE = {
  '@type': 'WebSite',
  '@id': `${SITE}/#website`,
  url: `${SITE}/`,
  name: 'У нас обед',
  inLanguage: 'ru-RU',
  publisher: { '@id': `${SITE}/#restaurant` },
  potentialAction: {
    '@type': 'SearchAction',
    target: { '@type': 'EntryPoint', urlTemplate: `${SITE}/menu?search={search_term_string}` },
    'query-input': 'required name=search_term_string',
  },
};

function buildMenuSchema() {
  if (!products.length) return null;
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const sections = categories.map((category) => ({
    '@type': 'MenuSection',
    name: category,
    hasMenuItem: products.filter((p) => p.category === category).map((p) => ({
      '@type': 'MenuItem',
      name: p.name,
      description: p.description || undefined,
      image: p.image ? `${SITE}/${String(p.image).replace(/^\/+/, '')}` : undefined,
      offers: {
        '@type': 'Offer',
        price: String(p.price),
        priceCurrency: 'RUB',
        availability: 'https://schema.org/InStock',
      },
    })),
  }));

  return {
    '@type': 'Menu',
    '@id': `${SITE}/menu#menu`,
    name: 'Меню столовой «У нас обед»',
    description: 'Завтраки, обеды в офис, комплексные обеды, банкеты и фуршеты на каждый день недели.',
    inLanguage: 'ru-RU',
    url: `${SITE}/menu`,
    hasMenuSection: sections,
  };
}

function buildGraph(file, meta, title) {
  const url = SITE + meta.url;
  const graph = [
    RESTAURANT,
    WEBSITE,
    {
      '@type': meta.schemaType || 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name: title,
      description: meta.desc,
      inLanguage: 'ru-RU',
      isPartOf: { '@id': `${SITE}/#website` },
      about: { '@id': `${SITE}/#restaurant` },
      primaryImageOfPage: { '@type': 'ImageObject', url: OG_IMAGE },
    },
  ];

  if (file !== 'index.html') {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: title.split(' — ')[0], item: url },
      ],
    });
  }

  if (file === 'index.html' && faq.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${SITE}/#faq`,
      mainEntity: faq.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    });
  }

  if (file === 'menu.html') {
    const menu = buildMenuSchema();
    if (menu) graph.push(menu);
  }

  if (meta.service === 'delivery' || meta.service === 'organizations') {
    graph.push({
      '@type': 'Service',
      '@id': `${url}#service`,
      name: meta.service === 'delivery' ? 'Доставка обедов в офис' : 'Питание для организаций и офисов',
      serviceType: meta.service === 'delivery' ? 'Доставка обедов' : 'Комплексные обеды для организаций',
      description: meta.desc,
      provider: { '@id': `${SITE}/#restaurant` },
      areaServed: [
        { '@type': 'City', name: 'Ростов-на-Дону' },
        { '@type': 'City', name: 'Батайск' },
        { '@type': 'City', name: 'Аксай' },
      ],
      url,
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

function buildNoscriptMenu() {
  if (!products.length) return '';
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const dayOrder = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

  const sections = categories.map((category) => {
    const list = products.filter((p) => p.category === category);
    const days = [...new Set(list.map((p) => (p.day || 'меню').toLowerCase()))]
      .sort((a, b) => dayOrder.indexOf(a) - dayOrder.indexOf(b));
    const dayBlocks = days.map((day) => {
      const items = list.filter((p) => (p.day || 'меню').toLowerCase() === day);
      const rows = items.map((p) =>
        `<li><strong>${esc(p.name)}</strong>${p.description ? ` — ${esc(p.description)}` : ''}${p.weight ? `, ${esc(p.weight)}` : ''} — ${esc(p.price)} ₽</li>`
      ).join('');
      const dayTitle = day === 'меню' ? '' : `<h4>${esc(day.charAt(0).toUpperCase() + day.slice(1))}</h4>`;
      return `${dayTitle}<ul>${rows}</ul>`;
    }).join('');
    return `<h3>${esc(category)}</h3>${dayBlocks}`;
  }).join('');

  return `<noscript>
        <div class="menu-noscript">
          <h2>Меню столовой «У нас обед»</h2>
          <p>Для фильтров, корзины и быстрого просмотра блюд включите JavaScript. Ниже — полный список блюд по категориям и дням недели.</p>
          ${sections}
        </div>
      </noscript>`;
}

function cleanHeadTags(html) {
  html = html.replace(/[ \t]*<!-- seo:start -->[\s\S]*?<!-- seo:end -->\s*/g, '');
  html = html.replace(/[ \t]*<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '');
  html = html.replace(/[ \t]*<meta\b[^>]*\bname=["'](?:description|robots|theme-color)"[^>]*>\s*/gi, '');
  html = html.replace(/[ \t]*<meta\b[^>]*\bname=["']geo\.[^"']+["'][^>]*>\s*/gi, '');
  html = html.replace(/[ \t]*<meta\b[^>]*\bname=["']ICBM["'][^>]*>\s*/gi, '');
  html = html.replace(/[ \t]*<meta\b[^>]*\bproperty=["']og:[^"']+["'][^>]*>\s*/gi, '');
  html = html.replace(/[ \t]*<meta\b[^>]*\bproperty=["']article:[^"']+["'][^>]*>\s*/gi, '');
  html = html.replace(/[ \t]*<meta\b[^>]*\bname=["']twitter:[^"']+["'][^>]*>\s*/gi, '');
  html = html.replace(/[ \t]*<link\b[^>]*\brel=["']canonical["'][^>]*>\s*/gi, '');
  html = html.replace(/[ \t]*<link\b[^>]*\brel=["'](?:icon|apple-touch-icon)["'][^>]*>\s*/gi, '');
  html = html.replace(/[ \t]*<link\b[^>]*\brel=["']preload["'][^>]*\bas=["']image["'][^>]*>\s*/gi, '');
  return html;
}

let processed = 0;
for (const [file, meta] of Object.entries(PAGES)) {
  if (!fs.existsSync(file)) {
    console.log('пропуск (нет файла):', file);
    continue;
  }

  let html = fs.readFileSync(file, 'utf8');
  html = cleanHeadTags(html);

  const title = meta.title;
  if (/<title>[\s\S]*?<\/title>/.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  } else {
    html = html.replace(/<\/head>/i, `  <title>${esc(title)}</title>\n</head>`);
  }

  const url = SITE + meta.url;
  const robots = meta.robots || 'index, follow, max-image-preview:large';
  const lines = [
    '  <!-- seo:start -->',
    `  <meta name="description" content="${esc(meta.desc)}">`,
    `  <meta name="robots" content="${robots}">`,
    `  <link rel="canonical" href="${url}">`,
    '  <meta property="og:type" content="website">',
    '  <meta property="og:site_name" content="У нас обед">',
    '  <meta property="og:locale" content="ru_RU">',
    `  <meta property="og:title" content="${esc(title)}">`,
    `  <meta property="og:description" content="${esc(meta.desc)}">`,
    `  <meta property="og:url" content="${url}">`,
    `  <meta property="og:image" content="${OG_IMAGE}">`,
    '  <meta property="og:image:width" content="1200">',
    '  <meta property="og:image:height" content="630">',
    `  <meta property="og:image:alt" content="${esc(OG_ALT)}">`,
    '  <meta name="twitter:card" content="summary_large_image">',
    `  <meta name="twitter:title" content="${esc(title)}">`,
    `  <meta name="twitter:description" content="${esc(meta.desc)}">`,
    `  <meta name="twitter:image" content="${OG_IMAGE}">`,
    `  <meta name="theme-color" content="${THEME_COLOR}">`,
  ];

  if (!meta.robots) {
    lines.push(
      '  <meta name="geo.region" content="RU-ROS">',
      '  <meta name="geo.placename" content="Батайск">',
      '  <meta name="geo.position" content="47.1367;39.7536">',
      '  <meta name="ICBM" content="47.1367, 39.7536">',
    );
  }

  lines.push(
    '  <link rel="icon" href="favicon.ico" sizes="any">',
    '  <link rel="icon" type="image/png" sizes="32x32" href="images/favicon-32.png">',
    '  <link rel="icon" type="image/png" sizes="16x16" href="images/favicon-16.png">',
    '  <link rel="apple-touch-icon" sizes="180x180" href="images/apple-touch-icon.png">',
  );

  if (meta.preload) {
    lines.push(`  <link rel="preload" as="image" href="${meta.preload}" fetchpriority="high">`);
  }

  if (!meta.robots) {
    const graph = buildGraph(file, meta, title);
    lines.push(`  <script type="application/ld+json">${JSON.stringify(graph).replace(/</g, '\\u003c')}</script>`);
  }

  lines.push('  <!-- seo:end -->');
  html = html.replace(/(<title>[\s\S]*?<\/title>)/, (m) => `${m}\n\n${lines.join('\n')}\n`);

  if (file === 'menu.html') {
    const noscript = buildNoscriptMenu();
    html = html.replace(
      /(<div id="menuGrid" class="product-grid">)\s*(?:<noscript>[\s\S]*?<\/noscript>\s*)?/,
      `$1\n      ${noscript}\n\n`
    );
  }

  fs.writeFileSync(file, html);
  processed += 1;
  console.log(`${file.padEnd(20)} title ${String(title.length).padStart(3)} | description ${String(meta.desc.length).padStart(3)}${meta.desc.length > 170 ? ' (!) длинно' : ''}`);
}

// sitemap.xml — только публичные страницы
const sitemapPages = Object.entries(PAGES).filter(([, m]) => m.priority && !m.robots);
const today = new Date().toISOString().slice(0, 10);
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...sitemapPages.map(([, m]) =>
    `  <url>\n    <loc>${SITE}${m.url}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${m.changefreq}</changefreq>\n    <priority>${m.priority}</priority>\n  </url>`
  ),
  '</urlset>',
  '',
].join('\n');
fs.writeFileSync('sitemap.xml', sitemap);

const robots = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /admin',
  'Disallow: /admin-full.html',
  'Disallow: /cart.html',
  'Disallow: /checkout.html',
  'Disallow: /orders.html',
  'Disallow: /favorites.html',
  'Disallow: /profile.html',
  'Disallow: /org-account.html',
  'Disallow: /maintenance.html',
  'Disallow: /403.html',
  'Disallow: /404.html',
  'Disallow: /500.html',
  'Disallow: /*?search=',
  'Disallow: /docs/',
  '',
  `Sitemap: ${SITE}/sitemap.xml`,
  `Host: usnayed-site.pages.dev`,
  '',
].join('\n');
fs.writeFileSync('robots.txt', robots);

console.log(`\nстраниц обработано: ${processed}`);
console.log(`sitemap.xml: ${sitemapPages.length} URL`);
console.log('robots.txt: создан');
