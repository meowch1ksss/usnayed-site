(function () {
  'use strict';

  const KEY = {
    theme: 'usnayed:theme',
    font: 'usnayed:font',
    size: 'usnayed:size'
  };
  const FONTS = ['hand', 'neat', 'clean', 'friendly', 'gothic', 'trebuchet'];
  const LABELS = {
    hand: 'Hand',
    neat: 'Neat',
    clean: 'Clean',
    friendly: 'Friendly',
    gothic: 'Gothic',
    trebuchet: 'Trebuchet'
  };

  const read = (key, fallback) => {
    try {
      return localStorage.getItem(key) || fallback;
    } catch (e) {
      return fallback;
    }
  };
  const save = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      /* приватный режим */
    }
  };

  let theme = read(KEY.theme, 'dark') === 'light' ? 'light' : 'dark';
  let font = FONTS.includes(read(KEY.font, 'hand')) ? read(KEY.font, 'hand') : 'hand';
  let size = Math.min(120, Math.max(90, Number(read(KEY.size, '100')) || 100));

  const root = document.documentElement;
  const applyTheme = () => {
    root.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#FAF4EA' : '#14100C');
  };
  const applyFont = () => root.setAttribute('data-font', font);
  const applySize = () => root.style.setProperty('--font-scale', String(size));

  applyTheme();
  applyFont();
  applySize();

  const icon = (name) => {
    if (name === 'sun') {
      return '<svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    }
    if (name === 'moon') {
      return '<svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.6A8.6 8.6 0 1 1 9.4 3.5a7 7 0 0 0 11.1 11.1Z"/></svg>';
    }
    return '';
  };

  function build() {
    const actions = document.querySelector('.header-actions');
    if (!actions || actions.querySelector('.pref-theme')) return;

    const wrap = document.createElement('div');
    wrap.className = 'pref';
    wrap.innerHTML = `
      <button class="pref-btn pref-theme" type="button" aria-label="Сменить тему" title="Тема">
        ${icon('sun')}${icon('moon')}
      </button>
      <button class="pref-btn pref-font" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="prefPanel" aria-label="Шрифт и размер текста" title="Шрифт и размер">Aa</button>
      <div class="pref-panel" id="prefPanel" role="dialog" aria-label="Оформление">
        <p class="pref-title">Шрифт заголовков</p>
        <div class="pref-fonts" role="group">
          ${FONTS.map((f) => `<button type="button" data-font="${f}">${LABELS[f]}</button>`).join('')}
        </div>
        <p class="pref-title">Размер текста</p>
        <div class="pref-size">
          <input type="range" min="90" max="120" step="5" value="${size}" aria-label="Размер текста">
          <output>${size}%</output>
        </div>
      </div>`;

    actions.insertBefore(wrap, actions.firstChild);

    const themeBtn = wrap.querySelector('.pref-theme');
    const fontBtn = wrap.querySelector('.pref-font');
    const panel = wrap.querySelector('.pref-panel');
    const fontBtns = [...wrap.querySelectorAll('[data-font]')];
    const range = wrap.querySelector('input[type="range"]');
    const out = wrap.querySelector('output');

    const markFont = () => fontBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.font === font));
    markFont();

    const close = () => {
      panel.classList.remove('is-open');
      fontBtn.setAttribute('aria-expanded', 'false');
    };

    themeBtn.addEventListener('click', () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      save(KEY.theme, theme);
      applyTheme();
    });

    fontBtn.addEventListener('click', () => {
      const open = !panel.classList.contains('is-open');
      panel.classList.toggle('is-open', open);
      fontBtn.setAttribute('aria-expanded', String(open));
    });

    fontBtns.forEach((btn) => btn.addEventListener('click', () => {
      font = btn.dataset.font;
      save(KEY.font, font);
      applyFont();
      markFont();
    }));

    range.addEventListener('input', () => {
      size = Number(range.value) || 100;
      out.textContent = size + '%';
      applySize();
      save(KEY.size, String(size));
    });

    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target)) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
