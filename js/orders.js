document.addEventListener('DOMContentLoaded', () => {
  const list = document.getElementById('ordersList');
  const clearBtn = document.getElementById('clearOrdersBtn');
  const clearWrapper = document.getElementById('clearOrdersWrapper');

  const currentUser = Store.getUser();
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  if (!currentUser) {
    if (clearWrapper) clearWrapper.style.display = 'none';
    if (list) {
      list.innerHTML = `
        <div class="orders-empty">
          <span class="orders-empty-glow" aria-hidden="true"></span>
          <span class="orders-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/><path d="M15 3v4h4"/>
            </svg>
          </span>
          <h3>Здесь будет история ваших обедов</h3>
          <p>Войдите в личный кабинет — и увидите все прошлые заказы, сможете повторить любой из них в один клик и не вводить адрес заново.</p>
          <div class="orders-empty-actions">
            <a href="profile.html" class="button button-primary">Войти в профиль <span aria-hidden="true">↗</span></a>
            <a href="menu.html" class="button button-quiet">Собрать обед</a>
          </div>
          <ul class="orders-empty-list">
            <li>Все заказы с составом и суммой</li>
            <li>Повтор заказа в один клик</li>
            <li>Дата и время каждой доставки</li>
          </ul>
        </div>
      `;
    }
    return;
  }

  async function loadOrders() {
    if (!list) return;
    list.innerHTML = '<p style="text-align: center; color: #a49ab8; padding: 40px 0;">Загрузка истории...</p>';
    if (clearWrapper) clearWrapper.style.display = 'none';

    try {
      const res = await Store.apiFetch(APP_CONFIG.API.orders + '?email=' + encodeURIComponent(currentUser.email));
      if (!res.ok) throw new Error('server');
      const orders = await res.json();

      if (!Array.isArray(orders) || !orders.length) {
        list.innerHTML = `<p style="text-align: center; color: #a49ab8; padding: 40px 0;">Вы пока не сделали ни одного заказа.</p>`;
        return;
      }

      if (clearWrapper) clearWrapper.style.display = 'block';

      list.innerHTML = orders.map((order, index) => {
        const items = Array.isArray(order.items) ? order.items : [];
        const date = new Date(order.date).toLocaleString('ru-RU', {
          day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });

        const totalQty = items.reduce((sum, i) => sum + Number(i.qty), 0);

        const itemsHtml = items.map(i => `
          <div class="order-item-row">
            <span class="order-item-name">${esc(i.name)}</span>
            <span class="order-item-qty">${Number(i.qty)} шт.</span>
            <span class="order-item-price">${Number(i.price) * Number(i.qty)} ₽</span>
          </div>
        `).join('');

        return `
          <article class="user-order-card" data-order-index="${index}">
            <div class="user-order-header" role="button" tabindex="0" aria-expanded="false">
              <div class="user-order-title">
                <h3><span class="user-order-num">Заказ №${esc(order.number)}</span><span class="user-order-status">выполнен</span></h3>
                <span class="user-order-date">${date} · ${totalQty} шт.</span>
              </div>
              <div class="user-order-total">
                ${esc(order.total)} ₽ <span class="arrow">▼</span>
              </div>
            </div>

            <div class="user-order-details">
              <div class="user-order-details-inner">
                <div class="user-order-items">
                  <small class="user-order-items-title">Состав заказа</small>
                  ${itemsHtml}
                </div>

                <div class="user-order-footer">
                  <div class="user-order-client">
                    <strong>${esc(order.name || 'Покупатель')}</strong> · ${esc(order.city || 'Город не указан')}
                  </div>
                  <button type="button" class="button button-quiet user-order-repeat" data-order-index="${index}">
                    ↻ Повторить в один клик
                  </button>
                </div>
              </div>
            </div>
          </article>
        `;
      }).join('');

      list.querySelectorAll('.user-order-header').forEach((header) => {
        const card = header.closest('.user-order-card');
        const toggle = () => {
          const opened = card.classList.toggle('open');
          header.setAttribute('aria-expanded', String(opened));
        };
        header.addEventListener('click', toggle);
        header.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          toggle();
        });
      });

      list.querySelectorAll('.user-order-repeat').forEach((button) => {
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          const order = orders[Number(button.dataset.orderIndex)];
          if (window.Reorder) window.Reorder.repeat(order);
          else if (window.repeatOrder) window.repeatOrder(order);
        });
      });

    } catch (err) {
      console.error(err);
      list.innerHTML = `<p style="text-align: center; color: #ff6d78; padding: 40px 0;">Ошибка загрузки истории заказов.</p>`;
    }
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      const confirmOverlay = document.getElementById('confirmOverlay');
      if (confirmOverlay) {
        confirmOverlay.classList.add('open');
        document.getElementById('confirmDelete').onclick = async () => {
          confirmOverlay.classList.remove('open');


          Store.clearOrders();
          if (list) list.innerHTML = `<p style="text-align: center; color: #a49ab8; padding: 40px 0;">История очищена.</p>`;
          if (clearWrapper) clearWrapper.style.display = 'none';
        };
        document.getElementById('confirmCancel').onclick = () => confirmOverlay.classList.remove('open');
      }
    });
  }

  loadOrders();
});