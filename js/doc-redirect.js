/* Переход к документам с коротким экраном «Перенаправляем...» */
(() => {
  'use strict';

  const DOCS_REDIRECT = {
    'privacy.html': {
      kind: 'privacy',
      title: 'Политика конфиденциальности',
      icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg>'
    },
    'cookies.html': {
      kind: 'cookies',
      title: 'Политика использования cookie',
      icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 12.5A8.5 8.5 0 1 1 11.5 3.5a3 3 0 0 0 4 4 3 3 0 0 0 5 5Z"/><circle cx="9" cy="10" r="1"/><circle cx="13.5" cy="14.5" r="1"/><circle cx="8.5" cy="15.5" r="1"/></svg>'
    },
    'licenses.html': {
      kind: 'licenses',
      title: 'Лицензии и шрифты',
      icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>'
    },
    'documents.html': {
      kind: 'documents',
      title: 'Документы',
      icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>'
    }
  };

  const REDIRECT_DELAY = 1000;
  let overlay = null;
  let timer = 0;
  let redirecting = false;

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.className = 'doc-redirect';
    overlay.id = 'docRedirect';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = `
      <div class="doc-redirect__backdrop" aria-hidden="true"></div>
      <div class="doc-redirect__card">
        <div class="doc-redirect__brand">У нас обед<span>.</span></div>
        <div class="doc-redirect__icon" data-doc-icon aria-hidden="true"></div>
        <p class="doc-redirect__label" data-doc-label></p>
        <p class="doc-redirect__text">Перенаправляем<span class="doc-redirect__dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></p>
        <div class="doc-redirect__bar" aria-hidden="true"><span></span></div>
      </div>`;
    document.body.appendChild(overlay);
    return overlay;
  }

  function hideOverlay() {
    clearTimeout(timer);
    timer = 0;
    redirecting = false;
    if (!overlay) return;
    overlay.classList.remove('is-visible', 'is-active');
    overlay.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('doc-redirect-open');
  }

  function showOverlay(url, doc) {
    const el = ensureOverlay();
    el.dataset.doc = doc.kind;
    el.querySelector('[data-doc-icon]').innerHTML = doc.icon;
    el.querySelector('[data-doc-label]').textContent = doc.title;
    el.setAttribute('aria-hidden', 'false');
    el.classList.remove('is-visible', 'is-active');
    document.documentElement.classList.add('doc-redirect-open');
    void el.offsetWidth;
    el.classList.add('is-visible', 'is-active');
    redirecting = true;
    clearTimeout(timer);
    timer = setTimeout(() => {
      window.location.assign(url);
    }, REDIRECT_DELAY);
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!target) return;
    const targetAttr = (target.getAttribute('target') || '').toLowerCase();
    if ((targetAttr && targetAttr !== '_self') || target.hasAttribute('download')) return;

    let url;
    try {
      url = new URL(target.href, window.location.href);
    } catch (e) {
      return;
    }
    const sameProtocol = url.protocol === window.location.protocol;
    const localFile = url.protocol === 'file:' && window.location.protocol === 'file:';
    if (!sameProtocol || (!localFile && url.origin !== window.location.origin)) return;

    const file = url.pathname.split('/').pop().toLowerCase();
    const doc = DOCS_REDIRECT[file];
    if (!doc) return;
    if (url.href === window.location.href) return;

    event.preventDefault();
    if (redirecting) return;
    showOverlay(url.href, doc);
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) hideOverlay();
  });
})();
