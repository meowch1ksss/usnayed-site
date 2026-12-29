(function () {
  'use strict';

  const isLocal = location.protocol === 'file:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    location.hostname === '';

  if (!isLocal) return;

  const demoOrders = [
    {
      number: 'ORD-482915',
      date: '2026-11-26T10:15:00+03:00',
      total: 2520,
      name: 'ООО «Ромашка»',
      email: 'office@romashka.ru',
      phone: '+7 (900) 123-45-67',
      city: 'Ростов-на-Дону',
      address: 'ул. Пушкинская, 12, офис 304',
      comment: 'Позвонить за 10 минут до приезда',
      deliveryTime: '26.11.2026, 13:00',
      deliveryMethod: 'courier',
      payerType: 'Юр. лицо',
      paymentMethod: 'bank',
      companyData: {
        legalAddress: 'г. Ростов-на-Дону, ул. Пушкинская, 12',
        inn: '6165123456',
        kpp: '616501001',
        fax: '—',
        contactPerson: 'Ирина'
      },
      items: [
        { name: 'Борщ Сибирский с фрикадельками', qty: 6, price: 100 },
        { name: 'Плов из говядины', qty: 6, price: 255 },
        { name: 'Салат Аксинья', qty: 6, price: 85 }
      ]
    },
    {
      number: 'ORD-771203',
      date: '2026-11-26T09:40:00+03:00',
      total: 1035,
      name: 'Алексей Мачулин',
      email: 'alex@example.com',
      phone: '+7 (918) 564-72-12',
      city: 'Батайск',
      address: 'Производственная ул., 8',
      comment: '',
      deliveryTime: '26.11.2026, 12:30',
      deliveryMethod: 'pickup',
      payerType: 'Физ. лицо',
      paymentMethod: 'cash',
      items: [
        { name: 'Суп молочный манный с маслом сливочным', qty: 2, price: 130 },
        { name: 'Рулет из омлета с мясом', qty: 1, price: 265 },
        { name: 'Индейка запеченная с грибами', qty: 3, price: 170 }
      ]
    },
    {
      number: 'ORD-309884',
      date: '2026-11-25T16:05:00+03:00',
      total: 1360,
      name: 'Бухгалтерия «Вектор»',
      email: 'food@vektor.ru',
      phone: '+7 (863) 311-32-12',
      city: 'Ростов-на-Дону',
      address: 'пр. Ворошиловский, 33, 2 этаж',
      comment: 'Разложить порции по подписанным пакетам',
      deliveryTime: '27.11.2026, 12:45',
      deliveryMethod: 'courier',
      payerType: 'Физ. лицо',
      paymentMethod: 'sber',
      items: [
        { name: 'Шурпа с говядиной', qty: 2, price: 105 },
        { name: 'Плов из говядины', qty: 2, price: 255 },
        { name: 'Хлеб белый/черный', qty: 2, price: 5 },
        { name: 'Сырники со сметаной', qty: 2, price: 95 }
      ]
    }
  ];

  const demoReviews = [
    {
      id: 'r1',
      name: 'Кристина',
      text: 'Все очень вкусно! Привезли прямо к вагону, накормили группу из 18 человек. Обратимся ещё.',
      status: 'pending',
      date: '2026-11-25T18:20:00+03:00'
    },
    {
      id: 'r2',
      name: 'Виктор Васильевич',
      text: 'Заказывали корпоратив. Еда горячая, порции большие, никто голодным не остался.',
      status: 'pending',
      date: '2026-11-24T09:10:00+03:00'
    },
    {
      id: 'r3',
      name: 'Юлия',
      text: 'Ходим в столовую на Портовой, всегда хороший ассортимент, невысокие цены, чисто и уютно.',
      status: 'approved',
      date: '2026-11-21T14:00:00+03:00'
    },
    {
      id: 'r4',
      name: 'Анжелика',
      text: 'Второй день заказываю еду, очень вкусно, буду заказывать ещё.',
      status: 'approved',
      date: '2026-11-19T12:35:00+03:00'
    }
  ];

  const respond = (data) => Promise.resolve(new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  }));

  const realFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const method = (init && init.method) || 'GET';

    if (url.indexOf('usnayed-api') !== -1) {
      if (url.indexOf('/api/orders') !== -1) {
        if (method === 'GET') return respond(demoOrders);
        return respond({ ok: true });
      }
      if (url.indexOf('/api/reviews') !== -1) {
        if (method === 'GET') return respond(demoReviews);
        return respond({ ok: true });
      }
      return respond({ ok: true });
    }

    return realFetch.apply(this, arguments);
  };

  try {
    Store.setUser({
      id: 0,
      username: 'Демо-админ',
      login: 'demo',
      email: 'demo@local',
      isAdmin: true
    });
    Store.setToken('demo-local-token');
  } catch (e) {
    /* хранилище недоступно */
  }

  window.__ADMIN_DEMO__ = true;

  document.addEventListener('DOMContentLoaded', function () {
    const header = document.querySelector('.admin-header');
    if (!header || header.querySelector('.admin-demo-flag')) return;
    const flag = document.createElement('span');
    flag.className = 'admin-demo-flag';
    flag.textContent = 'Демо без входа';
    header.appendChild(flag);
  });
})();
