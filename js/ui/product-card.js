(() => {
  'use strict';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const cartSvg = `<svg viewBox="0 0 24 24"><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg>`;
  const heartSvg = `<svg viewBox="0 0 24 24"><path d="M20.8 8.8c0 5-8.8 10-8.8 10s-8.8-5-8.8-10a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z"/></svg>`;


  function renderAction(id, qty, prevQty) {
    const sid = String(id);
    if (qty > 0) {
      const changed = prevQty !== undefined && Number(prevQty) !== Number(qty);
      return `
        <div class="qty-counter" data-id="${sid}"${changed ? ` data-prev="${prevQty}"` : ''}>
          <button type="button" class="qty-btn minus" data-action="minus" data-id="${sid}">−</button>
          <span class="qty-field">
            <input type="number" class="qty-input" data-action="input" data-id="${sid}" value="${qty}" min="1" max="99" aria-label="Количество">
          </span>
          <button type="button" class="qty-btn plus" data-action="plus" data-id="${sid}">+</button>
        </div>`;
    }
    return `
      <button class="add-cart" data-action="add" data-id="${sid}" aria-label="В корзину">
        ${cartSvg}
      </button>`;
  }

  function pulseChanged(root) {
    if (!root) return;
    root.querySelectorAll?.('.qty-counter[data-prev]').forEach((counter) => {
      const input = counter.querySelector('.qty-input');
      const from = Number(counter.dataset.prev);
      counter.removeAttribute('data-prev');
      if (!input || !Number.isFinite(from)) return;
      const to = Number(input.value);
      if (from === to) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const up = to > from;
      input.animate([
        { transform: `translateY(${up ? '45%' : '-45%'})`, opacity: 0.15 },
        { transform: 'translateY(0)', opacity: 1 },
      ], { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' });
    });
  }


  function renderProductCard(item, opts = {}) {
    const sid = String(item.id);
    const qty = Store.getCartQty(sid);
    const isFav = opts.favorite ?? Store.isFavorite(sid);
    const showFavBtn = opts.showFavoriteBtn !== false;
    const showRemoveFav = opts.onRemoveFavorite === true;

    return `
      <article class="product-card" data-card-id="${sid}">
        <div class="product-image-wrap" data-product="${sid}" data-quick-view="${sid}" role="button" tabindex="0" aria-label="Быстрый просмотр: ${esc(item.name)}">
          <img src="${esc(item.image)}" alt="${esc(item.name)}" loading="lazy"
               onerror="this.onerror=null;this.src='images/placeholder.svg'">
          <span class="product-quick-hint" aria-hidden="true">Быстрый просмотр</span>
        </div>

        ${showFavBtn ? `
          <button class="favorite-button ${isFav ? 'active' : ''}"
                  data-action="favorite" data-id="${sid}"
                  aria-label="${isFav ? 'Убрать из избранного' : 'В избранное'}"
                  aria-pressed="${isFav}">
            ${heartSvg}
          </button>` : ''}

        ${showRemoveFav ? `
          <button class="favorite-card-remove" data-action="remove-favorite" data-id="${sid}" aria-label="Удалить из избранного">✕</button>` : ''}

        <div class="product-info">
          <div class="product-category">${esc(item.category)}</div>
          <div class="product-title" data-quick-view="${sid}">${esc(item.name)}</div>
          <p class="product-desc">${esc(item.description || '')}</p>
          <div class="product-bottom">
            <div class="price-block">
              <span class="product-price">${item.price} ₽</span>
              <span class="product-weight">${esc(item.weight || '')}</span>
            </div>
            <div class="card-action-container">${renderAction(sid, qty)}</div>
          </div>
        </div>
      </article>`;
  }


  function updateActionUI(grid, id, { qty, favorite } = {}) {
    const card = grid.querySelector(`[data-card-id="${id}"]`);
    if (!card) return;

    if (qty !== undefined) {
      const container = card.querySelector('.card-action-container');
      if (container) {
        const prev = container.querySelector('.qty-input')?.value;
        container.innerHTML = renderAction(id, qty, prev === undefined ? undefined : Number(prev));
        pulseChanged(container);
      }
    }
    if (favorite !== undefined) {
      const favBtn = card.querySelector('.favorite-button');
      if (favBtn) {
        favBtn.classList.toggle('active', favorite);
        favBtn.setAttribute('aria-pressed', String(favorite));
        favBtn.setAttribute('aria-label', favorite ? 'Убрать из избранного' : 'В избранное');
      }
    }
  }


  const handlerMap = new WeakMap();

  let quickViewEl = null;
  let quickViewReturnFocus = null;
  let quickViewProduct = null;

  function quickViewMarkup() {
    return `
      <div class="quick-view__backdrop" data-qv-close></div>
      <div class="quick-view__panel" role="dialog" aria-modal="true" aria-labelledby="quickViewTitle">
        <button class="quick-view__close" type="button" data-qv-close aria-label="Закрыть быстрый просмотр">×</button>
        <div class="quick-view__media">
          <img id="quickViewImage" alt="">
          <span class="quick-view__badge" id="quickViewBadge"></span>
        </div>
        <div class="quick-view__content">
          <span class="quick-view__eyebrow" id="quickViewMeta"></span>
          <h2 class="quick-view__title" id="quickViewTitle"></h2>
          <p class="quick-view__desc" id="quickViewDesc"></p>
          <div class="quick-view__facts" id="quickViewFacts"></div>
          <div class="quick-view__buy">
            <div>
              <div class="quick-view__price" id="quickViewPrice"></div>
              <div class="quick-view__weight" id="quickViewWeight"></div>
            </div>
            <div class="quick-view__action" id="quickViewAction"></div>
          </div>
          <div class="quick-view__footer">
            <button class="quick-view__fav" type="button" id="quickViewFav" data-action="favorite">
              ${heartSvg}
              <span id="quickViewFavLabel">В избранное</span>
            </button>
            <a class="quick-view__cart-link" href="cart.html">Открыть корзину →</a>
          </div>
        </div>
      </div>`;
  }

  function syncProductCards(id) {
    const sid = String(id);
    const qty = Store.getCartQty(sid);
    const favorite = Store.isFavorite(sid);
    document.querySelectorAll(`.product-card[data-card-id="${sid}"]`).forEach((card) => {
      updateActionUI(card.parentElement || document, sid, { qty, favorite });
    });
  }

  function updateQuickViewState() {
    if (!quickViewEl || !quickViewProduct) return;
    const sid = String(quickViewProduct.id);
    const qvAction = quickViewEl.querySelector('#quickViewAction');
    if (qvAction) qvAction.innerHTML = renderAction(sid, Store.getCartQty(sid));

    const favBtn = quickViewEl.querySelector('#quickViewFav');
    const favLabel = quickViewEl.querySelector('#quickViewFavLabel');
    const isFav = Store.isFavorite(sid);
    if (favBtn) {
      favBtn.classList.toggle('active', isFav);
      favBtn.setAttribute('aria-pressed', String(isFav));
    }
    if (favLabel) favLabel.textContent = isFav ? 'В избранном' : 'В избранное';
  }

  function ensureQuickView() {
    if (quickViewEl) return quickViewEl;
    quickViewEl = document.createElement('div');
    quickViewEl.className = 'quick-view';
    quickViewEl.id = 'quickView';
    quickViewEl.hidden = true;
    quickViewEl.setAttribute('aria-hidden', 'true');
    quickViewEl.innerHTML = quickViewMarkup();
    document.body.appendChild(quickViewEl);

    quickViewEl.addEventListener('click', (event) => {
      if (event.target.closest('[data-qv-close]')) {
        closeQuickView();
        return;
      }
      const btn = event.target.closest('button[data-action]');
      if (!btn || !quickViewProduct) return;
      event.preventDefault();
      event.stopPropagation();
      const id = btn.dataset.id || String(quickViewProduct.id);
      const action = btn.dataset.action;
      if (action === 'add' || action === 'plus') {
        Store.addToCart(id, +1);
        if (window.showToast) window.showToast(`«${quickViewProduct.name}» добавлен в корзину`, 'success', quickViewProduct.image);
      } else if (action === 'minus') {
        Store.addToCart(id, -1);
        if (window.showToast) window.showToast(`«${quickViewProduct.name}» удалён из корзины`, 'error', quickViewProduct.image);
      } else if (action === 'favorite') {
        const isFav = Store.toggleFavorite(id);
        if (window.showToast) {
          window.showToast(
            isFav ? `«${quickViewProduct.name}» добавлен в избранное` : `«${quickViewProduct.name}» удалён из избранного`,
            isFav ? 'success' : 'error',
            quickViewProduct.image
          );
        }
      }
      updateQuickViewState();
      syncProductCards(id);
    });

    quickViewEl.addEventListener('change', (event) => {
      if (!event.target.classList.contains('qty-input') || !quickViewProduct) return;
      const id = event.target.dataset.id || String(quickViewProduct.id);
      let qty = parseInt(event.target.value, 10);
      if (!Number.isFinite(qty) || qty < 1) qty = 1;
      if (qty > 99) qty = 99;
      const cart = Store.getCart();
      const row = cart.find(item => item.id === String(id));
      if (row) row.qty = qty;
      else cart.push({ id: String(id), qty });
      Store.saveCart(cart);
      updateQuickViewState();
      syncProductCards(id);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && quickViewEl && !quickViewEl.hidden) closeQuickView();
    });
    return quickViewEl;
  }

  function openQuickView(id) {
    const item = findProduct(id);
    if (!item) return;
    const qv = ensureQuickView();
    quickViewProduct = item;
    const sid = String(item.id);

    qv.querySelector('#quickViewImage').src = item.image || 'images/placeholder.svg';
    qv.querySelector('#quickViewImage').alt = item.name || '';
    const badge = qv.querySelector('#quickViewBadge');
    badge.textContent = item.badge || item.day || '';
    badge.hidden = !badge.textContent;

    qv.querySelector('#quickViewMeta').textContent = item.category || '';
    qv.querySelector('#quickViewTitle').textContent = item.name || '';
    const desc = qv.querySelector('#quickViewDesc');
    desc.textContent = item.description || 'Домашнее блюдо из нашего меню.';
    desc.hidden = false;

    const facts = qv.querySelector('#quickViewFacts');
    const meta = Array.isArray(item.meta) && item.meta.length ? item.meta : [item.weight].filter(Boolean);
    facts.innerHTML = meta.map(value => `<span>${esc(value)}</span>`).join('') +
      (item.day ? `<span>${esc(item.day)}</span>` : '');

    qv.querySelector('#quickViewPrice').textContent = `${item.price} ₽`;
    qv.querySelector('#quickViewWeight').textContent = item.weight || '';

    const favBtn = qv.querySelector('#quickViewFav');
    favBtn.hidden = false;
    updateQuickViewState();

    quickViewReturnFocus = document.activeElement;
    qv.hidden = false;
    qv.setAttribute('aria-hidden', 'false');
    document.body.classList.add('quick-view-open');
    requestAnimationFrame(() => qv.classList.add('open'));
    const closeBtn = qv.querySelector('.quick-view__close');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  function closeQuickView() {
    if (!quickViewEl || quickViewEl.hidden) return;
    quickViewEl.classList.remove('open');
    quickViewEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('quick-view-open');
    const el = quickViewEl;
    setTimeout(() => {
      if (!el.classList.contains('open')) el.hidden = true;
    }, 220);
    if (quickViewReturnFocus && typeof quickViewReturnFocus.focus === 'function') {
      quickViewReturnFocus.focus({ preventScroll: true });
    }
  }

  function findRoot(el) {
    for (let node = el; node; node = node.parentElement) {
      if (handlerMap.has(node)) return node;
    }
    return null;
  }

  function bindProductGrid(grid, handlers = {}) {
    if (!grid) return;
    handlerMap.set(grid, handlers);

    if (window.__pcBound) return;
    window.__pcBound = true;

    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-quick-view]');
      if (trigger && !e.target.closest('button')) {
        const id = trigger.dataset.quickView;
        if (id) {
          e.preventDefault();
          openQuickView(id);
        }
        return;
      }

      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      if (!btn.closest('.product-card, .cart-item, .search-result-item')) return;

      e.preventDefault();
      e.stopPropagation();

      const action = btn.dataset.action;

      const id = btn.dataset.id || btn.closest('[data-id]')?.dataset.id;

      if (!id) return;

      const root = findRoot(btn);
      if (!root) return;

      const product = findProduct(id);
      const h = handlerMap.get(root) || {};

      switch (action) {
        case 'add':             h.onAdd?.(id, product); break;
        case 'plus':            h.onPlus?.(id, product); break;
        case 'minus':           h.onMinus?.(id, product); break;
        case 'favorite':        h.onFavorite?.(id, product); break;
        case 'remove-favorite': h.onRemoveFavorite?.(id, product); break;
        case 'remove':          h.onRemove?.(id, product); break;
      }
    }, true);

    document.addEventListener('keydown', (e) => {
      const trigger = e.target.closest('[data-quick-view]');
      if (!trigger || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.target.closest('button')) return;
      e.preventDefault();
      const id = trigger.dataset.quickView;
      if (id) openQuickView(id);
    });

    document.addEventListener('change', (e) => {
      if (!e.target.classList.contains('qty-input')) return;
      const id = e.target.dataset.id || e.target.closest('[data-id]')?.dataset.id;
      if (!id) return;

      const root = findRoot(e.target);
      if (!root) return;

      handlerMap.get(root)?.onInput?.(id, findProduct(id), e.target);
    }, true);
  }

  function findProduct(id) {
    const products = window.LUNCH_DATA?.products ?? [];
    return products.find(p => String(p.id) === String(id));
  }


  function defaultAdd(grid, id, product, toast = window.showToast) {
    Store.addToCart(id, +1);
    updateActionUI(grid, id, { qty: Store.getCartQty(id) });
    if (toast && product) toast(`«${product.name}» добавлен в корзину`, 'success', product.image);
  }

  function defaultMinus(grid, id, product, toast = window.showToast) {
    if (Store.getCartQty(id) > 0) {
      Store.addToCart(id, -1);
      updateActionUI(grid, id, { qty: Store.getCartQty(id) });
      if (toast && product) toast(`«${product.name}» удалён из корзины`, 'error', product.image);
    }
  }

  function defaultInput(grid, id, _product, inputEl) {
    let q = parseInt(inputEl.value, 10);
    if (isNaN(q) || q < 1) q = 1;
    if (q > 99) q = 99;
    const cart = Store.getCart();
    const item = cart.find(i => i.id === String(id));
    if (item) { item.qty = q; Store.saveCart(cart); }
    updateActionUI(grid, id, { qty: q });
  }

  function defaultFavorite(grid, id, product, toast = window.showToast) {
    const isFav = Store.toggleFavorite(id);
    updateActionUI(grid, id, { favorite: isFav });
    if (toast && product) {
      toast(isFav ? `«${product.name}» добавлен в избранное` : `«${product.name}» удалён из избранного`, isFav ? 'success' : 'error', product.image);
    }
    return isFav;
  }


  window.ProductCard = {
    render: renderProductCard,
    renderAction,
    pulseChanged,
    updateUI: updateActionUI,
    bind: bindProductGrid,
    find: findProduct,
    esc,
    defaultAdd, defaultMinus, defaultInput, defaultFavorite,
    openQuickView, closeQuickView,
  };
})();