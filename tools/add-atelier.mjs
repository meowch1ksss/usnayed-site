import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'index.html', 'about.html', 'cart.html', 'checkout.html', 'contacts.html',
  'cookies.html', 'delivery.html', 'favorites.html', 'licenses.html', 'menu.html',
  'orders.html', 'organizations.html', 'privacy.html', 'profile.html', 'admin.html',
];

for (const f of files) {
  const p = path.join(ROOT, f);
  let t = readFileSync(p, 'utf8');
  const before = t;

  // 1. Prata в ссылке Google Fonts (или добавить ссылку, если её нет)
  const fontLink = /<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]+" rel="stylesheet">/;
  if (fontLink.test(t)) {
    t = t.replace(fontLink, (m) => (m.includes('family=Prata') || m.includes('Prata') ? m : m.replace(/family=/, 'family=Prata&family=')));
  } else {
    t = t.replace(
      /<\/head>/,
      '  <link href="https://fonts.googleapis.com/css2?family=Prata&display=swap" rel="stylesheet">\n</head>'
    );
  }

  // 2. atelier.css последним
  if (!t.includes('css/atelier.css')) {
    t = t.replace(
      /(<link rel="stylesheet" href="css\/meowk-badge\.css">)/,
      '$1\n  <link rel="stylesheet" href="css/atelier.css">'
    );
  }

  if (t !== before) {
    writeFileSync(p, t, 'utf8');
    console.log('updated', f);
  } else {
    console.log('unchanged', f);
  }
}
