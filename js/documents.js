/**
 * Единая страница «Документы»:
 * колонка со списком документов переключает письменную версию на сайте.
 * Адрес страницы обновляется хэшем (#usloviya, #soglasie, ...), поэтому
 * ссылку на конкретный документ можно скопировать или открыть напрямую.
 */
(function () {
  'use strict';

  const app = document.querySelector('[data-docs]');
  if (!app) return;

  const links = Array.from(app.querySelectorAll('[data-doc-link]'));
  const views = Array.from(app.querySelectorAll('.doc-view[data-doc]'));
  if (!links.length || !views.length) return;

  const ids = views.map(function (v) { return v.dataset.doc; });
  // Старые якоря со страницы-карточек (d1…d4) продолжают открывать документы
  const LEGACY = { d1: 'usloviya', d2: 'soglasie', d3: 'dogovor', d4: 'shifty' };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function resolveId(hash) {
    const raw = decodeURIComponent((hash || '').replace(/^#/, ''));
    const id = LEGACY[raw] || raw;
    return ids.indexOf(id) !== -1 ? id : ids[0];
  }

  function activate(id, opts) {
    const next = ids.indexOf(id) !== -1 ? id : ids[0];

    views.forEach(function (view) {
      const on = view.dataset.doc === next;
      view.classList.toggle('is-active', on);
      if (on) view.removeAttribute('aria-hidden');
      else view.setAttribute('aria-hidden', 'true');
    });

    links.forEach(function (link) {
      const on = link.dataset.docLink === next;
      link.classList.toggle('is-active', on);
      if (on) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });

    if (opts && opts.hash) {
      try {
        history.replaceState(null, '', '#' + next);
      } catch (e) {
        /* file:// и песочницы могут запретить replaceState — не критично */
      }
    }

    const activeLink = links.find(function (l) { return l.dataset.docLink === next; });
    const activeView = views.find(function (v) { return v.dataset.doc === next; });
    return { link: activeLink, view: activeView };
  }

  app.classList.add('is-ready');
  activate(resolveId(window.location.hash), { hash: false });

  app.addEventListener('click', function (event) {
    const link = event.target instanceof Element ? event.target.closest('[data-doc-link]') : null;
    if (!link) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();

    const id = link.dataset.docLink;
    const changed = !link.classList.contains('is-active');
    const res = activate(id, { hash: true });

    const mobile = window.matchMedia('(max-width: 760px)').matches;
    const behavior = reduceMotion.matches ? 'auto' : 'smooth';

    // На телефоне прокручиваем ленту документов к активной вкладке
    if (mobile && res.link && res.link.scrollIntoView) {
      res.link.scrollIntoView({ behavior: behavior, block: 'nearest', inline: 'center' });
    }

    if (!changed) return;

    // Показываем начало выбранного документа: на телефоне — сам документ,
    // на десктопе — начало блока (если пользователь прокручен ниже)
    if (mobile) {
      if (res.view) {
        requestAnimationFrame(function () {
          const top = res.view.getBoundingClientRect().top + window.scrollY - 12;
          if (window.scrollY < top - 40) window.scrollTo({ top: top - 12, behavior: behavior });
        });
      }
    } else {
      const r = app.getBoundingClientRect();
      if (r.top < 0) app.scrollIntoView({ behavior: behavior, block: 'start' });
    }
  });

  window.addEventListener('hashchange', function () {
    activate(resolveId(window.location.hash), { hash: false });
  });

  app.addEventListener('click', function (event) {
    const btn = event.target instanceof Element ? event.target.closest('[data-doc-print]') : null;
    if (!btn) return;
    window.print();
  });
})();
