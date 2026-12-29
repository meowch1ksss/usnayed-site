(function () {
  "use strict";
  var KEY = "meowk_admin_lang";
  var lang = localStorage.getItem(KEY);
  if (lang !== "en") lang = "ru";

  var RU = {
    "Dashboards": "Дашборды",
    "Analytics": "Аналитика",
    "Reports": "Жалобы",
    "Settings": "Настройки",
    "My Profile": "Мой профиль",
    "Account Information": "Данные аккаунта",
    "Manage Users": "Пользователи",
    "Admin Panel": "Админ-панель",
    "Manage Customer": "Клиенты",
    "Reviews": "Отзывы",
    "Sessions": "Сессии",
    "Data Sharing": "Обмен данными",
    "Upload Data": "Загрузка данных",
    "Delete All Hydrants": "Удалить все данные",
    "How-To Videos": "Видеоинструкции",
    "Welcome,": "Добро пожаловать,",
    "Shared with": "Доступ есть у",
    "Dispatch Logs": "Журнал заявок",
    "Activity Logs": "Журнал активности",
    "All User": "Все пользователи",
    "Date From": "Дата с",
    "Date To": "Дата по",
    "Source": "Источник",
    "All sources": "Все источники",
    "Filter": "Фильтр",
    "Total Records": "Всего записей",
    "+ New order": "+ Новый заказ",
    "New order": "Новый заказ",
    "Download Raw Data": "Скачать данные",
    "Search": "Поиск",
    "User": "Пользователь",
    "Time Stamp": "Дата и время",
    "Error Flag": "Ошибка",
    "Previous": "Назад",
    "Next": "Вперёд",
    "Avatar image": "Аватар",
    "Upload avatar": "Загрузить аватар",
    "Display name": "Отображаемое имя",
    "Your name": "Ваше имя",
    "Save changes": "Сохранить",
    "Loading…": "Загрузка…",
    "Loading...": "Загрузка…",
    "No reports.": "Жалоб нет.",
    "No reviews.": "Отзывов нет.",
    "No active sessions.": "Активных сессий нет.",
    "No rows match the filter.": "Нет записей по фильтру.",
    "No records yet.": "Записей пока нет.",
    "No description.": "Описание не добавлено.",
    "Client": "Клиент",
    "Request failed. Check Worker and database.": "Ошибка запроса. Проверьте Worker и базу.",
    "Access denied or session expired.": "Доступ запрещён или сессия истекла.",
    "Stage saved.": "Этап сохранён.",
    "New one-time link created.": "Новая одноразовая ссылка создана.",
    "Order created. One-time client link is ready.": "Заказ создан. Одноразовая ссылка готова.",
    "Link copied.": "Ссылка скопирована.",
    "Copy failed. Select the link manually.": "Не удалось скопировать. Выделите ссылку вручную.",
    "Saved.": "Сохранено.",
    "Avatar ready — press Save changes.": "Аватар готов — нажмите «Сохранить».",
    "Could not save (storage full).": "Не удалось сохранить (хранилище заполнено).",
    "Report updated.": "Жалоба обновлена.",
    "Review updated.": "Отзыв обновлён.",
    "Session revoked.": "Сессия завершена.",
    "Current session": "Текущая сессия",
    "This section is not available yet.": "Этот раздел пока недоступен.",
    "You": "Вы",
    "you": "это вы",
    "From": "От кого",
    "Message": "Сообщение",
    "Status": "Статус",
    "Actions": "Действия",
    "Author": "Автор",
    "Text": "Текст",
    "Rating": "Оценка",
    "Pending": "На модерации",
    "Approved": "Одобренные",
    "Rejected": "Отклонённые",
    "Deleted": "Удалённые",
    "Admin": "Админ",
    "Signed in": "Вход",
    "Expires": "Истекает",
    "Revoke": "Завершить",
    "Refresh": "Обновить",
    "new": "новый",
    "reviewing": "на рассмотрении",
    "resolved": "решён",
    "rejected": "отклонён",
    "pending": "на модерации",
    "approved": "одобрен",
    "deleted": "удалён",
    "Stage / status": "Этап / статус",
    "Brief & planning": "Бриф и планирование",
    "Design": "Дизайн",
    "Development": "Разработка",
    "Review": "Проверка",
    "Launch": "Запуск",
    "Support": "Поддержка",
    "Done": "Завершён",
    "Paused": "Приостановлен",
    "Cancelled": "Отменён",
    "Update title": "Заголовок обновления",
    "What changed?": "Что изменилось?",
    "Comment for client": "Комментарий клиенту",
    "Optional": "Необязательно",
    "Show to client": "Показывать клиенту",
    "Save stage": "Сохранить этап",
    "New access link": "Новая ссылка доступа",
    "Open cabinet ↗": "Открыть кабинет ↗",
    "Client name": "Имя клиента",
    "Project title": "Название проекта",
    "Site type": "Тип сайта",
    "Short summary": "Краткое описание",
    "Create order & get link": "Создать заказ и получить ссылку",
    "One-time client link:": "Одноразовая ссылка для клиента:",
    "Copy": "Копировать",
    "Users": "Пользователи",
    "Customers": "Клиенты",
    "Customer": "Клиент",
    "Orders": "Заказы",
    "Email": "Почта",
    "Name": "Имя",
    "Created": "Создан",
    "Pending reviews": "Отзывы на модерации",
    "Approved reviews": "Одобренные отзывы",
    "New reports": "Новые жалобы",
    "Download your data as CSV files.": "Скачайте данные в CSV.",
    "Orders CSV": "Заказы CSV",
    "Users CSV": "Пользователи CSV",
    "Customers CSV": "Клиенты CSV",
    "Reviews CSV": "Отзывы CSV",
    "Reports CSV": "Жалобы CSV",
    "Add a review manually — it is published immediately.": "Добавить отзыв вручную — публикуется сразу.",
    "Add review": "Добавить отзыв",
    "Deleted reviews — restore them here anytime.": "Удалённые отзывы — восстановите здесь в любой момент.",
    "Review restored.": "Отзыв восстановлен.",
    "Review added.": "Отзыв добавлен.",
    "Downloaded.": "Скачано.",
    "No users.": "Пользователей нет.",
    "No customers.": "Клиентов нет.",
    "No deleted reviews.": "Удалённых отзывов нет.",
    "Quick guide to the admin panel:": "Краткая инструкция по админ-панели:",
    "Add a new order — the client link appears after saving.": "Добавьте заказ — ссылка для клиента появится после сохранения.",
    "Open an order row to change its stage and see updates.": "Раскройте строку заказа, чтобы сменить этап и увидеть обновления.",
    "Reports & Reviews": "Жалобы и отзывы",
    "In Reports, mark a complaint as reviewing, resolved, or rejected.": "В «Жалобах» отметьте обращение как «на рассмотрении», «решён» или «отклонён».",
    "In Reviews, approve or reject incoming reviews. Deleted ones stay in the Trash section.": "В «Отзывах» одобряйте или отклоняйте новые отзывы. Удалённые остаются в разделе удалённых.",
    "See who is signed in to the panel and revoke other sessions.": "Смотрите, кто вошёл в панель, и завершайте чужие сессии.",
    "Requests": "Заявки",
    "Contact": "Контакт",
    "Project": "Проект",
    "Budget": "Бюджет",
    "Deadline": "Срок",
    "Waiting": "Ожидание",
    "In review": "Рассмотрение",
    "In progress": "В работе",
    "Completed": "Сделано",
    "No requests.": "Заявок нет.",
    "Status saved.": "Статус сохранён."
  };

  function apTranslate(text) {
    if (lang !== "ru" || text == null) return text;
    var key = String(text).trim();
    if (RU[key]) return String(text).split(key).join(RU[key]);
    return text;
  }
  window.apTranslate = apTranslate;

  var ATTRS = ["placeholder", "aria-label", "title"];

  function applyNode(node) {
    if (node.nodeType === 3) {
      var parent = node.parentElement;
      if (parent && (parent.tagName === "SCRIPT" || parent.tagName === "STYLE")) return;
      var t = node.nodeValue;
      if (!t) return;
      var key = t.trim();
      if (key && RU[key]) node.nodeValue = t.split(key).join(RU[key]);
      return;
    }
    if (node.nodeType !== 1) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var attr = ATTRS[i];
      if (node.hasAttribute && node.hasAttribute(attr)) {
        var v = node.getAttribute(attr);
        var k = v.trim();
        if (k && RU[k]) node.setAttribute(attr, v.split(k).join(RU[k]));
      }
    }
    if (node.tagName === "TEMPLATE" && node.content) walk(node.content);
  }

  function walk(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) applyNode(n);
  }

  function setSelector() {
    var sel = document.querySelector("[data-lang-select]");
    if (sel) sel.value = lang;
  }

  function start() {
    setSelector();
    if (lang === "ru") walk(document.body);
    if (window.MutationObserver) {
      var mo = new MutationObserver(function (muts) {
        if (lang !== "ru") return;
        muts.forEach(function (m) {
          m.addedNodes.forEach(function (n) {
            if (n.nodeType === 1) {
              applyNode(n);
              var walker = document.createTreeWalker(n, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
              var c;
              while ((c = walker.nextNode())) applyNode(c);
            } else if (n.nodeType === 3) {
              applyNode(n);
            }
          });
        });
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    var sel = document.querySelector("[data-lang-select]");
    if (sel) sel.addEventListener("change", function () {
      localStorage.setItem(KEY, sel.value === "en" ? "en" : "ru");
      location.reload();
    });
  }

  window.setAdminLang = function (next) {
    lang = next === "en" ? "en" : "ru";
    localStorage.setItem(KEY, lang);
    location.reload();
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
