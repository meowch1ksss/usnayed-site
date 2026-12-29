document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('orgAccountForm');
  if (!form) return;

  const ordersList = document.getElementById('orgOrdersList');
  const ordersStatus = document.getElementById('orgOrdersStatus');
  const accountStatus = document.getElementById('orgAccountStatus');
  const countEl = document.getElementById('orgOrdersCount');
  const sumEl = document.getElementById('orgOrdersSum');
  const lastEl = document.getElementById('orgOrdersLast');
  const invoiceModal = document.getElementById('orgInvoiceModal');
  const invoiceDoc = document.getElementById('orgInvoiceDoc');
  const resetBtn = document.getElementById('orgAccountReset');
  const printBtn = document.getElementById('orgInvoicePrint');

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const fmt = new Intl.NumberFormat('ru-RU');
  const toast = (message, type = 'success') => {
    if (window.showToast) window.showToast(message, type);
  };

  let profile = Store.getOrgProfile() || {};
  let orders = [];

  function formData() {
    const data = new FormData(form);
    return {
      companyName: String(data.get('companyName') || '').trim(),
      inn: String(data.get('inn') || '').replace(/\D/g, ''),
      kpp: String(data.get('kpp') || '').replace(/\D/g, ''),
      legalAddress: String(data.get('legalAddress') || '').trim(),
      deliveryAddress: String(data.get('deliveryAddress') || '').trim(),
      contactPerson: String(data.get('contactPerson') || '').trim(),
      phone: String(data.get('phone') || '').trim(),
      email: String(data.get('email') || '').trim(),
    };
  }

  function fillForm(data) {
    const fields = ['companyName', 'inn', 'kpp', 'legalAddress', 'deliveryAddress', 'contactPerson', 'phone', 'email'];
    fields.forEach((name) => {
      const input = form.elements[name];
      if (input) input.value = data?.[name] || '';
    });
  }

  function updateAccountStatus() {
    if (!accountStatus) return;
    const saved = Boolean(profile.companyName);
    accountStatus.textContent = saved ? 'Сохранено' : 'Не заполнено';
    accountStatus.classList.toggle('is-saved', saved);
  }

  function setOrdersStatus(text, state) {
    if (!ordersStatus) return;
    ordersStatus.textContent = text;
    ordersStatus.classList.toggle('is-saved', state === 'ok');
    ordersStatus.classList.toggle('is-error', state === 'error');
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('ru-RU', {
      day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  function renderOrders() {
    if (!ordersList) return;
    if (!orders.length) {
      ordersList.innerHTML = `
        <div class="org-orders-empty">
          <strong>Заказов юрлица пока нет</strong>
          <span>Оформите заказ в меню как юридическое лицо — он появится здесь вместе со счётом.</span>
          <a class="button button-primary" href="menu.html">Перейти в меню <span aria-hidden="true">↗</span></a>
        </div>`;
      if (countEl) countEl.textContent = '0';
      if (sumEl) sumEl.textContent = '0 ₽';
      if (lastEl) lastEl.textContent = '—';
      setOrdersStatus('Нет заказов', 'ok');
      return;
    }

    const totalSum = orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
    if (countEl) countEl.textContent = String(orders.length);
    if (sumEl) sumEl.textContent = `${fmt.format(totalSum)} ₽`;
    if (lastEl) {
      const lastDate = new Date(orders[0].date);
      lastEl.textContent = Number.isNaN(lastDate.getTime()) ? '—' : lastDate.toLocaleDateString('ru-RU');
    }
    setOrdersStatus(`${orders.length} ${orders.length === 1 ? 'заказ' : orders.length < 5 ? 'заказа' : 'заказов'}`, 'ok');

    ordersList.innerHTML = orders.map((order, index) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const totalQty = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
      const itemsHtml = items.map((item) => `
        <div class="org-order-item-row">
          <span>${esc(item.name)}</span>
          <span>${Number(item.qty) || 0} шт.</span>
          <strong>${fmt.format((Number(item.price) || 0) * (Number(item.qty) || 0))} ₽</strong>
        </div>`).join('');

      return `
        <details class="org-order-card">
          <summary class="org-order-summary">
            <span class="org-order-main">
              <strong>Заказ №${esc(order.number)}</strong>
              <small>${esc(formatDate(order.date))} · ${totalQty} шт.</small>
            </span>
            <span class="org-order-side">
              <b>${fmt.format(Number(order.total) || 0)} ₽</b>
              <span class="org-order-chevron" aria-hidden="true">▾</span>
            </span>
          </summary>
          <div class="org-order-body">
            <div class="org-order-items">${itemsHtml}</div>
            <div class="org-order-footer">
              <span class="org-order-payment">Оплата: банковский перевод</span>
              <div class="org-order-actions">
                <button type="button" class="button button-quiet org-order-invoice" data-org-invoice="${index}">Счёт</button>
                <button type="button" class="button button-primary org-order-repeat" data-org-repeat="${index}">↻ Повторить в один клик</button>
              </div>
            </div>
          </div>
        </details>`;
    }).join('');
  }

  async function loadOrders() {
    if (!ordersList) return;
    const currentUser = Store.getUser();
    const email = currentUser?.email || profile.email;
    if (!email) {
      orders = [];
      ordersList.innerHTML = `<p class="org-orders-hint">Укажите и сохраните e-mail организации — здесь появится история заказов и счета.</p>`;
      setOrdersStatus('Нужен e-mail', 'error');
      return;
    }

    setOrdersStatus('Загрузка…', '');
    ordersList.innerHTML = `<p class="org-orders-hint">Загружаем заказы…</p>`;
    try {
      const res = await Store.apiFetch(APP_CONFIG.API.orders + '?email=' + encodeURIComponent(email));
      if (!res.ok) throw new Error('server');
      const all = await res.json();
      const list = Array.isArray(all) ? all : [];
      orders = list.filter((order) => {
        if (order.payerType === 'Юр. лицо') return true;
        if (order.companyData && (order.companyData.inn || order.companyData.kpp || order.companyData.legalAddress)) return true;
        return Boolean(profile.companyName && String(order.name || '').trim().toLowerCase() === profile.companyName.trim().toLowerCase());
      });
      renderOrders();
    } catch (err) {
      console.error('[org-account] orders load failed', err);
      ordersList.innerHTML = `<p class="org-orders-hint is-error">Не удалось загрузить заказы. Попробуйте обновить страницу позже.</p>`;
      setOrdersStatus('Ошибка загрузки', 'error');
    }
  }

  function showInvoice(order) {
    if (!invoiceModal || !invoiceDoc) return;
    if (!profile.companyName) {
      toast('Сначала сохраните реквизиты организации', 'error');
      form.elements.companyName?.focus();
      return;
    }
    const items = Array.isArray(order.items) ? order.items : [];
    const rows = items.map((item, index) => {
      const price = Number(item.price) || 0;
      const qty = Number(item.qty) || 0;
      return `<tr><td>${index + 1}</td><td>${esc(item.name)}</td><td>${qty}</td><td>${fmt.format(price)} ₽</td><td>${fmt.format(price * qty)} ₽</td></tr>`;
    }).join('');

    invoiceDoc.innerHTML = `
      <div class="org-invoice__top">
        <div>
          <span class="org-invoice__label">Поставщик</span>
          <strong>ООО «У нас обед»</strong>
          <p>Доставка обедов в офис<br>8 (918) 564-72-12 · kolibri831@yandex.ru</p>
        </div>
        <div class="org-invoice__title">
          <span class="org-invoice__label">Предварительный счёт</span>
          <h2>Счёт на оплату № ${esc(order.number)}</h2>
          <p>от ${esc(formatDate(order.date))}</p>
        </div>
      </div>
      <div class="org-invoice__parties">
        <div>
          <span class="org-invoice__label">Покупатель</span>
          <strong>${esc(profile.companyName)}</strong>
          <p>${profile.inn ? `ИНН ${esc(profile.inn)}` : ''}${profile.kpp ? ` / КПП ${esc(profile.kpp)}` : ''}</p>
          ${profile.legalAddress ? `<p>${esc(profile.legalAddress)}</p>` : ''}
          ${profile.contactPerson || profile.phone ? `<p>${esc(profile.contactPerson || '')}${profile.contactPerson && profile.phone ? ' · ' : ''}${esc(profile.phone || '')}</p>` : ''}
        </div>
        <div>
          <span class="org-invoice__label">Доставка</span>
          <p>${esc(order.deliveryTime || '—')}</p>
          <p>${esc(profile.deliveryAddress || order.address || profile.legalAddress || '—')}</p>
        </div>
      </div>
      <table class="org-invoice__table">
        <thead><tr><th>№</th><th>Наименование</th><th>Кол-во</th><th>Цена</th><th>Сумма</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="org-invoice__total">
        <span>Итого к оплате</span>
        <strong>${fmt.format(Number(order.total) || 0)} ₽</strong>
      </div>
      <p class="org-invoice__note">Документ сформирован автоматически для оплаты банковским переводом. Для выставления официального счёта с полными реквизитами поставщика позвоните нам: 8 (918) 564-72-12.</p>`;

    invoiceModal.hidden = false;
    requestAnimationFrame(() => invoiceModal.classList.add('open'));
    document.body.classList.add('invoice-open');
    invoiceModal.querySelector('#orgInvoicePrint')?.focus({ preventScroll: true });
  }

  function closeInvoice() {
    if (!invoiceModal || invoiceModal.hidden) return;
    invoiceModal.classList.remove('open');
    document.body.classList.remove('invoice-open');
    setTimeout(() => {
      if (!invoiceModal.classList.contains('open')) invoiceModal.hidden = true;
    }, 200);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = formData();

    if (!data.companyName) {
      toast('Укажите название организации', 'error');
      form.elements.companyName.focus();
      return;
    }
    if (!/^(?:\d{10}|\d{12})$/.test(data.inn)) {
      toast('ИНН должен состоять из 10 или 12 цифр', 'error');
      form.elements.inn.focus();
      return;
    }
    if (data.kpp && !/^\d{9}$/.test(data.kpp)) {
      toast('КПП должен состоять из 9 цифр', 'error');
      form.elements.kpp.focus();
      return;
    }
    if (!data.phone || data.phone.replace(/\D/g, '').length < 10) {
      toast('Укажите телефон для связи', 'error');
      form.elements.phone.focus();
      return;
    }
    if (!data.email || !form.elements.email.checkValidity()) {
      toast('Укажите корректный e-mail', 'error');
      form.elements.email.focus();
      return;
    }

    profile = { ...data, updatedAt: new Date().toISOString() };
    Store.saveOrgProfile(profile);
    updateAccountStatus();
    toast('Реквизиты организации сохранены', 'success');
    loadOrders();
  });

  resetBtn?.addEventListener('click', () => {
    if (!window.confirm('Очистить реквизиты организации на этом устройстве?')) return;
    Store.clearOrgProfile();
    profile = {};
    form.reset();
    updateAccountStatus();
    loadOrders();
    toast('Реквизиты очищены', 'success');
  });

  ordersList?.addEventListener('click', (event) => {
    const invoiceButton = event.target.closest('[data-org-invoice]');
    if (invoiceButton) {
      event.preventDefault();
      const order = orders[Number(invoiceButton.dataset.orgInvoice)];
      if (order) showInvoice(order);
      return;
    }
    const repeatButton = event.target.closest('[data-org-repeat]');
    if (repeatButton) {
      event.preventDefault();
      const order = orders[Number(repeatButton.dataset.orgRepeat)];
      if (order && window.Reorder) window.Reorder.repeat(order);
    }
  });

  invoiceModal?.addEventListener('click', (event) => {
    if (event.target.closest('[data-invoice-close]')) closeInvoice();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && invoiceModal && !invoiceModal.hidden) closeInvoice();
  });

  printBtn?.addEventListener('click', () => window.print());

  // Подставляем контактные данные из профиля, если кабинет ещё не заполнен.
  const currentUser = Store.getUser();
  if (!profile.companyName && currentUser) {
    profile = {
      ...profile,
      email: profile.email || currentUser.email || '',
      contactPerson: profile.contactPerson || `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim(),
      phone: profile.phone || currentUser.phone || '',
    };
  }

  fillForm(profile);
  updateAccountStatus();
  loadOrders();
});
