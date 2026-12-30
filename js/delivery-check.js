/* ==========================================================================
   Проверка доставки по адресу.
   Сейчас проверка идёт по подтверждённым городам доставки. Если появятся
   списки улиц/районов, их можно добавить в CONFIG.cities[key].streets — 
   функция cityIsAvailable уже готова к такому расширению.
   ========================================================================== */
(() => {
  'use strict';

  const CONFIG = Object.freeze({
    cities: Object.freeze({
      rostov: Object.freeze({ label: 'Ростов-на-Дону', streets: null }),
      bataysk: Object.freeze({ label: 'Батайск', streets: null }),
      aksay: Object.freeze({ label: 'Аксай', streets: null }),
    }),
    minLunches: 5,
    freeFromLunches: 5,
    workDays: 'Пн–Пт',
    workTime: '08:30–15:00',
    sameDayCutoff: Object.freeze({ hours: 8, minutes: 30 }),
    nextDayCutoff: Object.freeze({ hours: 13, minutes: 30 }),
    pickupAddress: 'Производственная ул., 8, Батайск',
    phone: '8 (918) 564-72-12',
    phoneHref: 'tel:+79185647212',
  });

  const PLACEHOLDER_HTML = `
    <div class="dc-placeholder">
      <span class="dc-placeholder-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z"/>
          <circle cx="12" cy="10" r="2.6"/>
          <path d="M4 20h16"/>
        </svg>
      </span>
      <strong>Проверим ваш город</strong>
      <p>Укажите город и улицу с домом — покажем условия доставки и ближайшее время.</p>
    </div>`;

  const CITY_PATTERNS = [
    ['bataysk', /(^|[^а-яе])батайск(?:е)?([^а-яе]|$)/],
    ['aksay', /(^|[^а-яе])акса(?:й|е)([^а-яе]|$)/],
    ['rostov', /(^|[^а-яе])ростов(?:е)?([^а-яе]|$)/],
  ];

  // Основные нерабочие праздничные дни РФ. Точные переносы выходных
  // и график работы столовой могут отличаться — итог подтверждает менеджер.
  const HOLIDAYS = new Set();
  [2026, 2027, 2028].forEach((year) => {
    for (let day = 1; day <= 8; day += 1) {
      HOLIDAYS.add(`${year}-01-${String(day).padStart(2, '0')}`);
    }
    ['02-23', '03-08', '05-01', '05-09', '06-12', '11-04'].forEach((monthDay) => {
      HOLIDAYS.add(`${year}-${monthDay}`);
    });
  });

  const localDateKey = (date) => (
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  );

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));

  const normalize = (value) => String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();

  function detectCity(text) {
    const normalized = normalize(text);
    if (!normalized) return null;
    const match = CITY_PATTERNS.find(([, pattern]) => pattern.test(normalized));
    return match ? match[0] : null;
  }

  function validateAddress(raw) {
    const value = String(raw || '').replace(/\s+/g, ' ').trim();
    if (value.length < 5 || !/[A-Za-zА-Яа-яЁё]/.test(value)) {
      return {
        ok: false,
        message: 'Введите улицу и дом — без адреса проверить доставку не получится.',
      };
    }
    if (!/\d/.test(value)) {
      return {
        ok: false,
        message: 'Добавьте номер дома — так менеджеру будет проще подтвердить доставку по вашему адресу.',
      };
    }
    return { ok: true, value };
  }

  const isWorkday = (date) => {
    const day = date.getDay();
    return day >= 1 && day <= 5 && !HOLIDAYS.has(localDateKey(date));
  };

  /**
   * Ближайшая дата, на которую ещё можно оформить доставку:
   * — в день доставки до 08:30;
   * — на следующий календарный день до 13:30;
   * — доставка по рабочим дням (Пн–Пт) без основных праздников.
   */
  function getEarliestDeliveryDate(now = new Date()) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let offset = 0; offset < 21; offset += 1) {
      const candidate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      if (!isWorkday(candidate)) continue;

      const deadline = offset === 0
        ? new Date(today.getFullYear(), today.getMonth(), today.getDate(), CONFIG.sameDayCutoff.hours, CONFIG.sameDayCutoff.minutes, 0, 0)
        : new Date(candidate.getFullYear(), candidate.getMonth(), candidate.getDate() - 1, CONFIG.nextDayCutoff.hours, CONFIG.nextDayCutoff.minutes, 0, 0);

      if (now.getTime() <= deadline.getTime()) return candidate;
    }
    return null;
  }

  function formatDeliveryDate(date, now = new Date()) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return 'уточнит менеджер';

    const fmtDayMonth = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
    const fmtWeekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'long' });
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const daysDiff = Math.round((startDate - startToday) / 86400000);
    const dayMonth = fmtDayMonth.format(date);

    if (daysDiff === 0) return `сегодня, ${dayMonth}`;
    if (daysDiff === 1) return `завтра, ${dayMonth}`;

    const weekday = fmtWeekday.format(date);
    return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${dayMonth}`;
  }

  function cityIsAvailable(cityKey) {
    return Boolean(cityKey && cityKey !== 'other' && CONFIG.cities[cityKey]);
  }

  function buildSuccessHtml(cityKey, address, now = new Date()) {
    const city = CONFIG.cities[cityKey];
    const earliest = getEarliestDeliveryDate(now);
    const dateLabel = earliest ? formatDeliveryDate(earliest, now) : 'уточнит менеджер';

    return `
      <div class="dc-answer dc-answer--ok">
        <div class="dc-answer-top">
          <span class="dc-badge dc-badge--ok">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/>
              <path d="m8 12.5 2.6 2.6 5.4-5.6"/>
            </svg>
            Доставка доступна
          </span>
          <span class="dc-city-pill">${escapeHtml(city.label)}</span>
        </div>
        <p class="dc-answer-address">${escapeHtml(address)}</p>
        <p class="dc-answer-lead">Город входит в зону доставки. Возможность доставки по конкретному адресу и точное время подтвердит менеджер.</p>
        <dl class="dc-details">
          <div class="dc-detail">
            <dt>Стоимость</dt>
            <dd>Бесплатно при заказе от ${CONFIG.freeFromLunches} комплексных обедов</dd>
          </div>
          <div class="dc-detail">
            <dt>Ближайшая дата</dt>
            <dd>${escapeHtml(dateLabel)}</dd>
          </div>
          <div class="dc-detail">
            <dt>Время доставки</dt>
            <dd>${escapeHtml(CONFIG.workDays)}, ${escapeHtml(CONFIG.workTime)}</dd>
          </div>
          <div class="dc-detail">
            <dt>Минимальный заказ</dt>
            <dd>${CONFIG.minLunches} комплексных обедов</dd>
          </div>
        </dl>
        <div class="dc-answer-actions">
          <a class="dc-btn dc-btn--primary" href="menu.html">Собрать заказ <span aria-hidden="true">↗</span></a>
          <a class="dc-btn" href="${CONFIG.phoneHref}">Позвонить</a>
        </div>
        <p class="dc-answer-note">Дата и время ориентировочные — окончательно согласуем при оформлении. Заказ до 13:30 — на следующий день, до 08:30 — в день доставки. Самовывоз: ${escapeHtml(CONFIG.pickupAddress)}.</p>
      </div>`;
  }

  function buildUnavailableHtml(address) {
    const cityLabels = Object.values(CONFIG.cities).map((city) => city.label).join(', ');
    return `
      <div class="dc-answer dc-answer--no">
        <div class="dc-answer-top">
          <span class="dc-badge dc-badge--no">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/>
              <path d="M12 7v6"/>
              <path d="M12 16.5h.01"/>
            </svg>
            Пока не доставляем
          </span>
          <span class="dc-city-pill">Другой город</span>
        </div>
        <p class="dc-answer-address">${escapeHtml(address)}</p>
        <p class="dc-answer-lead">Работаем по Ростову-на-Дону, Батайску и Аксаю. Если у вас офис за городом или большой заказ — позвоните, обсудим индивидуальные условия.</p>
        <dl class="dc-details">
          <div class="dc-detail">
            <dt>Зона доставки</dt>
            <dd>${escapeHtml(cityLabels)}</dd>
          </div>
          <div class="dc-detail">
            <dt>Минимальный заказ</dt>
            <dd>${CONFIG.minLunches} комплексных обедов</dd>
          </div>
        </dl>
        <div class="dc-answer-actions">
          <a class="dc-btn dc-btn--primary" href="${CONFIG.phoneHref}">Позвонить ${escapeHtml(CONFIG.phone)}</a>
          <a class="dc-btn" href="contacts.html">Контакты</a>
        </div>
      </div>`;
  }

  function init() {
    const form = document.getElementById('deliveryCheckForm');
    const addressInput = document.getElementById('dcAddress');
    const errorEl = document.getElementById('dcError');
    const resultEl = document.getElementById('dcResult');
    if (!form || !addressInput || !errorEl || !resultEl) return;

    const cityInputs = Array.from(form.querySelectorAll('input[name="dcCity"]'));
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

    const selectedCity = () => {
      const checked = cityInputs.find((input) => input.checked);
      return checked ? checked.value : '';
    };

    const setCity = (cityKey) => {
      if (!cityKey) return;
      const input = cityInputs.find((item) => item.value === cityKey);
      if (input) input.checked = true;
    };

    const resetResult = () => {
      if (resultEl.dataset.state || resultEl.querySelector('.dc-answer')) {
        resultEl.innerHTML = PLACEHOLDER_HTML;
        delete resultEl.dataset.state;
      }
    };

    const clearError = () => {
      errorEl.hidden = true;
      errorEl.textContent = '';
      addressInput.removeAttribute('aria-invalid');
    };

    const showError = (message, field = addressInput) => {
      errorEl.textContent = message;
      errorEl.hidden = false;
      if (field === addressInput) {
        addressInput.setAttribute('aria-invalid', 'true');
        addressInput.focus();
      }
    };

    const revealResult = () => {
      if (!resultEl || typeof resultEl.scrollIntoView !== 'function') return;
      // На узком экране результат может оказаться ниже сгиба — мягко подводим к нему.
      if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) {
        resultEl.scrollIntoView({
          block: 'nearest',
          behavior: prefersReduced && prefersReduced.matches ? 'auto' : 'smooth',
        });
      }
    };

    cityInputs.forEach((input) => {
      input.addEventListener('change', () => {
        clearError();
        resetResult();
      });
    });

    addressInput.addEventListener('input', () => {
      clearError();
      resetResult();
      const detected = detectCity(addressInput.value);
      if (detected) setCity(detected);
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      clearError();

      const checkedAddress = validateAddress(addressInput.value);
      if (!checkedAddress.ok) {
        showError(checkedAddress.message);
        resetResult();
        return;
      }

      const detected = detectCity(checkedAddress.value);
      if (detected) setCity(detected);

      const cityKey = detected || selectedCity();
      if (!cityKey) {
        resetResult();
        showError('Выберите город доставки — например, Ростов-на-Дону, Батайск или Аксай.');
        return;
      }

      if (!cityIsAvailable(cityKey)) {
        resultEl.dataset.state = 'no';
        resultEl.innerHTML = buildUnavailableHtml(checkedAddress.value);
        revealResult();
        return;
      }

      resultEl.dataset.state = 'ok';
      resultEl.innerHTML = buildSuccessHtml(cityKey, checkedAddress.value);
      revealResult();
    });
  }

  // Публичный API для проверок и будущего расширения по улицам.
  window.DeliveryCheck = {
    config: CONFIG,
    detectCity,
    validateAddress,
    getEarliestDeliveryDate,
    formatDeliveryDate,
    cityIsAvailable,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
