# Аудит безопасности usnayed-site — 30.12.2026

## Граница аудита

Статический фронтенд — в папке `usnayed-site` (Cloudflare Pages, `https://usnayed-site.pages.dev`). API и БД — Cloudflare Worker `usnayed-api` (`https://usnayed-api.aleksejmaculin1.workers.dev`) и база D1 `usnayed-db`.

В ходе работ (30.12.2026) исходный код Worker был скопирован из Cloudflare Dashboard в `cloudflare-worker/worker.js`, переписан под защищённую версию и задеплоен (версия **`59a97002`**, Active), в D1 применена миграция `cloudflare-worker/migrations/2026-12-30-security.sql`, клиент синхронизирован с новым API.

## Что исправлено в серверной части (Cloudflare Worker + D1)

Файл `cloudflare-worker/worker.js` — новая защищённая версия. Развёрнута в Dashboard → Workers & Pages → usnayed-api → Edit code → Deploy.

1. **Доступ только к своим данным (п. 1).**
   - `GET /api/orders` без токена → `401`. Пользователь видит только свои заказы (`user_id`, `email`, `user_email` из сессии); параметр `?email=` для обычного пользователя игнорируется, администратор может фильтровать по email.
   - `DELETE /api/orders` и `GET /api/reviews?status=all|pending|rejected` — только администратор.
   - `PUT /api/profile` берёт `userId` из сессии, а не из тела; смена пароля перехеширует его и отзывает остальные сессии пользователя.
   - Отзывы: `GET /api/reviews` без `status` отдаёт только `approved`.

2. **Админ-панель (п. 2).**
   - Админ-вход через `ADMIN_LOGIN`/`ADMIN_PASSWORD` из секретов Worker; выдаётся отдельная серверная сессия с `is_admin=1` и TTL 8 часов.
   - Каждый админский запрос проверяет сессию в D1 (`isAdmin()`), JWT-подписи больше не используются; `JWT_SECRET` не нужен.

3. **Сессии (п. 3).**
   - Opaque-токен (32 случайных байта); в D1 хранится только его SHA-256 (`sessions`). TTL пользовательской сессии 24 часа, админской — 8 часов.
   - `POST /api/logout` отзывает сессию (ставит `revoked_at`). Клиент (`Store.logout()`) вызывает его при выходе из профиля и админки.
   - Ограничение: токен по-прежнему хранится в `localStorage` (`nyxora:token`) — переход на HttpOnly-cookie потребует переделки клиента и CORS-политики.

4. **Сброс пароля на 30 минут (п. 4).**
   - `POST /api/password/forgot` — обобщённый ответ, токен 32 байта хранится хешем в `password_reset_tokens` (`expires_at = now + 1800`, одноразовый `used_at`), предыдущие токены пользователя гасятся.
   - `POST /api/password/reset` — проверяет токен, меняет пароль на PBKDF2-хеш, помечает токен использованным и отзывает все сессии пользователя.
   - Новая страница `reset-password.html` + `js/reset-password.js` и ссылка «Забыли пароль?» в `profile.html`.
   - Письмо со ссылкой отправляется через Resend API, если заданы секреты `RESEND_API_KEY` и `MAIL_FROM`. **Пока они не заданы — письмо не уходит** (эндпоинт отвечает обобщённо, ошибок наружу не выдаёт).

5. **Пароли (п. 5).**
   - Новые пароли: PBKDF2-SHA256, 100 000 итераций, случайная соль 16 байт, формат `pbkdf2_sha256$<iter>$<salt-b64>$<hash-b64>`, сравнение по времени.
   - Старые пароли в D1 (на момент миграции — 2 пользователя, оба хранили пароль открытым текстом) проверяются один раз и при успешном входе автоматически перехешируются.
   - Минимальная длина пароля — 8 символов (клиент и сервер).

6. **Google-вход (п. 6).**
   - Старый `/api/auth/google` принимал `email` из тела без проверки и позволял войти в любой аккаунт. Маршрут отключён: отвечает `410 google_auth_disabled`. На клиенте Google-вход удалён ранее.

7. **CORS, тело запроса, заголовки.**
   - CORS по белому списку `ALLOWED_ORIGINS` (по умолчанию `https://usnayed-site.pages.dev`), `Vary: Origin`, неизвестный Origin не отражается.
   - JSON-ответы с `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
   - Ограничение размера тела — 100 000 символов; строки очищаются от `\u0000` и обрезаются по длине; email и минимальные поля валидируются.

8. **Лимиты попыток (п. 11)** — таблица `rate_limits` по IP (`CF-Connecting-IP`):
   - регистрация — 5/час, вход — 10 за 15 минут, сброс пароля (запрос) — 5/час, установка нового пароля — 5 за 15 минут;
   - профиль — 60/час, отзывы — 10/час, заказы — 30/час.
   - При превышении — `429` с `Retry-After` и сообщением «Слишком много попыток. Попробуйте позже.». Клиент показывает это сообщение в toast.

9. **Журнал входов (п. 12)** — таблица `auth_events` (`ts, ip, user_agent, login, event, reason`): успешные и неудачные входы, регистрация, смена/сброс пароля, отказы по лимиту. Пароли, токены и заголовки `Authorization` в журнал не пишутся.

10. **Цены и состав заказа (п. 14).**
    - `POST /api/orders` принимает только `id` и `qty`; цены, названия, вес и итог считаются на сервере по таблице `products` (107 позиций из `js/data.js`, миграция применена). Позиция не из каталога → `400 invalid_items`.
    - Количество — целое 1–99, не более 100 позиций; итог и вес из тела запроса игнорируются; `user_id`/email для вошедшего пользователя берутся из сессии.
    - Уведомление в Telegram экранирует HTML-символы (`escapeTg`), чтобы пользовательский текст не ломал разметку сообщения.

11. **Клиент синхронизирован с новым API.**
    - `profile.js` (`v=4`): форма «Забыли пароль?», пароль от 8 символов, выход с отзывом сессии через `Store.logout()`.
    - `store.js`: метод `logout()` (вызывает `POST /api/logout` с токеном и чистит `localStorage`).
    - `config.js`: эндпоинты `logout`, `passwordForgot`, `passwordReset`.
    - `checkout.js` (`v=5`): показывает сообщение сервера при ошибке оформления заказа.
    - `admin.js` (`v=1`): поля доставки/оплаты из БД (`delivery_method`, `payment_method`) понимаются наравне с camelCase; выход в админке отзывает сессию.
    - `reset-password.html`, `js/reset-password.js` (`v=1`), правила noindex/no-referrer в `_headers`.
    - `checkout.js` по-прежнему отправляет `price`/`total`/`weight`, но сервер их игнорирует и пересчитывает сам.

## Что исправлено во фронтенде (сессия 30.12.2026, ранее)

1. **Удалён небезопасный Google-вход через Supabase.** Из `profile.html` удалён CDN-скрипт `@supabase/supabase-js`, из `profile.js` — публичный ключ и вход без проверки токена. Кнопки «Войти через Google» убраны.
2. **Закрыты XSS-точки:** `showToast` через `textContent`, экранирование в `site.js` (отзывы), `admin.js` (печать заказа и карточки, `data-*` вместо inline-JS), `checkout.js` (таблица и оплата), проверка аватара в `admin-portal.js`.
3. **Клиентская проверка файлов:** аватар JPG/PNG/WebP ≤ 2 МБ; меню — JSON/CSV/TXT/XLSX/XLS/DOCX/DOC/PNG/JPG/WebP ≤ 10 МБ (только UX, на сервере загрузки файлов нет).
4. **Заголовки в `_headers`:** HSTS, CSP (`object-src 'none'`, `frame-ancestors 'self'`, `form-action`, `upgrade-insecure-requests`), Permissions-Policy, COOP, `X-XSS-Protection: 0`; noindex/no-store для `/admin*`, `/srdfgkjavdbaskjdf/*`, `/reset-password.html`.
5. **Flatpickr 4.6.13** перенесён в `vendor/flatpickr/`.
6. **`.gitignore`** закрывает `.env`, `.dev.vars`, `.wrangler/`, ключи, `.audit/`.
7. **`tools/linkcheck.mjs`** проверяет `vendor/`.

## Что найдено в git-истории

Проверено 156 коммитов и 612 уникальных текстовых blob-объектов. Найдены:
- **Демо-пароли:** `password: 'admin'`, `password: 'social_demo'`, `password: 'social_auth'`, `password: 'lj_auth'` в истории `js/profile.js`.
- **Supabase-проект `jaotffxttfwkzueivmru.supabase.co`:** `sb_publishable_WhjwO7fhYAB4W8IQAAiYrg_AraRcEgs`, anon JWT `eyJhbGciOiJIUzI1NiIs...`, `sb_publishable_J0eXhuE8bJd3Vz1eGWxnFQ_JOO1f_p9` (до удаления из кода).
- **Не найдено:** `service_role`, Cloudflare/AWS-ключей, приватных ключей, `.env`-файлов.

### Что перевыпустить
1. Ключи Supabase проекта `jaotffxttfwkzueivmru` (перевыпустить API-ключи, включить и проверить RLS).
2. Пароль администратора, если он совпадал с `admin` или другим найденным паролем.
3. Очистить историю git (`git filter-repo`/BFG) и force-push — только после перевыпуска ключей.

## 16 пунктов

| № | Пункт | Статус | Что ещё нужно |
|---|---|---|---|
| 1 | База данных / только свои данные | **Исправлено в Worker**: владелец заказа/профиля определяется по серверной сессии, `?email=` не обходит проверку. | Проверить RLS в Supabase, если проект ещё используется; удалить сам Supabase-проект, если он не нужен. |
| 2 | Админ-панель | **Исправлено в Worker**: каждый админский запрос проверяет сессию с `is_admin=1`; XSS в печати закрыт, CSP/noindex добавлены. | Удалить публичную копию `srdfgkjavdbaskjdf/` после согласования. |
| 3 | Авторизация и срок сессии | **Частично**: серверные opaque-сессии в D1, TTL 24 ч / 8 ч (админ), отзыв через `/api/logout`, смена и сброс пароля отзывают сессии. | Перейти с `localStorage` на HttpOnly-cookie (потребует переделки клиента); выполнить Google-вход снова только с серверной проверкой токена. |
| 4 | Одноразовый сброс пароля на 30 минут | **Реализовано**: `password_reset_tokens` (хеш, 30 мин, одноразовый), `/api/password/forgot`, `/api/password/reset`, страница `reset-password.html`. | Задать секреты `RESEND_API_KEY` и `MAIL_FROM` в Worker, чтобы письма реально отправлялись. |
| 5 | Пароли Argon2id/bcrypt | **Реализовано**: PBKDF2-SHA256 100 000 итераций, соль, legacy-пароли перехешируются при входе. | Argon2id недоступен в Web Crypto; при желании перейти на bcrypt/Argon2 через отдельную библиотеку. |
| 6 | API-ключи в браузере | **Исправлено**: Supabase-ключей и Google-auth в клиенте нет; `/api/auth/google` отключён (410). | Перевыпустить ключи Supabase (см. выше). |
| 7 | Переменные окружения | **Исправлено**: `.gitignore` закрывает `.env`, `.dev.vars`, ключи; в проекте их нет. Секреты Worker задаются в Dashboard. | В Cloudflare Worker → Settings → Variables and Secrets проверить, что все секреты имеют тип Secret; `JWT_SECRET` больше не используется — можно удалить. |
| 8 | Утечки в git-истории | **Проверено, отчёт выше.** | Перевыпустить ключи Supabase, сменить админ-пароль, очистить историю. |
| 9 | HTTPS и редирект с HTTP | **Проверено на проде**: `http://` → `301` на `https://`, HSTS и CSP в ответе. | — |
| 10 | XSS | **Исправлены найденные точки** на клиенте; Worker очищает входные строки и экранирует Telegram. CSP пока с `'unsafe-inline'`. | Позже вынести inline-скрипты/стили и перейти на nonce/хеши. |
| 11 | Лимиты на вход, регистрацию, сброс, платные API | **Реализовано в Worker** (`rate_limits`: вход 10/15 мин, регистрация 5/ч, forgot 5/ч, reset 5/15 мин, заказы 30/ч, отзывы 10/ч, профиль 60/ч; 429 + Retry-After). | Лимиты считаются по IP (`CF-Connecting-IP`); при желании добавить отдельный лимит по логину/email. Платных API на сайте нет. |
| 12 | Логирование подозрительных входов | **Реализовано**: таблица `auth_events` (время, IP, User-Agent, логин, событие, причина); пароли и токены не пишутся. | Ограничить доступ к таблице и чистить старые записи при необходимости. |
| 13 | Загрузка файлов | **Частично**: клиент проверяет тип/размер аватара и меню. Серверного эндпоинта загрузки файлов нет. | Если появится серверная загрузка — проверять MIME по сигнатуре, перекодировать изображения, запретить SVG/HTML/JS. |
| 14 | Цены и оплата | **Исправлено в Worker**: состав, цены, вес и итог считаются по таблице `products`; данные о цене из браузера игнорируются. | Если добавите онлайн-оплату — проверять подпись/статус платёжного webhook на сервере. |
| 15 | Лишние пакеты | **Не применимо**: `package.json` и `node_modules` нет; Supabase CDN удалён. | В проекте MEOWK выполнить `npm ls --depth=0`/`depcheck`. |
| 16 | Уязвимые зависимости | **Частично**: Flatpickr зафиксирован локально (4.6.13). Остаётся `js/vendor/three.min.js` (r149) и внешние карты Яндекса. | Обновить Three.js с проверкой 3D-сцены; в проекте MEOWK выполнить `npm audit`. |

## Применённая миграция D1 (`cloudflare-worker/migrations/2026-12-30-security.sql`)

Применена в Dashboard → D1 `usnayed-db` → Console (консоль выполняет одну инструкцию за раз, поэтому — по одному запросу):

- созданы таблицы `sessions`, `rate_limits`, `auth_events`, `password_reset_tokens`, `products`;
- в `products` загружены 107 позиций из `js/data.js` (`LUNCH_DATA.products`) — проверено: `SELECT COUNT(*) FROM products` → 107;
- `reviews.status` на месте (DEFAULT `'pending'`), записей на момент миграции не было;
- в `orders` тестовый мусорный заказ, созданный при проверке на старой версии Worker во время раскатки, удалён (`DELETE FROM orders WHERE id = 'ORD-1798637062060'`, осталось 0 записей).
- Индексы (`idx_sessions_user`, `idx_sessions_expires`, `idx_auth_events_ts`, `idx_reset_tokens_user`) — в SQL-файле; при желании применить одним запросом каждый.

## Результаты проверки

На копии проекта (`C:\Users\aleks\AppData\Local\Temp\gigatool\usnayed-security-copy-20261230b`):
- `node .audit/security-check.mjs` — **23/23** (добавлена проверка, что в `worker.js` нет Supabase-ключей и клиентского `supabaseClient`; клиентская проверка Google-auth не реагирует на серверную заглушку `/api/auth/google` в `cloudflare-worker/worker.js`).
- `node tools/inspect-seo.mjs` — 0 ошибок; `node tools/linkcheck.mjs` — 1020 ссылок, осталась только старая битая `client.html <- admin-full.html`.
- `node .audit/test-profile-ui.mjs`, `test-checkout-captcha.mjs`, `test-features.mjs` — прошли.

На проде (после деплоя Worker `59a97002`):
- `POST /api/auth/google` → `410 {"error":"google_auth_disabled"}`;
- `GET /api/orders` и `GET /api/orders?email=victim@example.com` без токена → `401`; `GET /api/reviews?status=all` без токена → `401`; `PUT /api/profile` без токена → `401`;
- `POST /api/orders` с пустыми `items` → `400 invalid_items`; `POST /api/login` с неверными данными → `401` с сообщением;
- `GET /api/reviews` → `200 []` с `Cache-Control: no-store`; `OPTIONS` preflight → `204`, `Access-Control-Allow-Origin` — только `https://usnayed-site.pages.dev` (даже при `Origin: https://evil.example`);
- `http://usnayed-site.pages.dev/` → `301` на `https://`; HTTPS-ответ содержит HSTS, CSP, Permissions-Policy, COOP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, X-XSS-Protection: 0.

## Что нужно сделать тебе

1. **Секреты почты для сброса пароля:** в Cloudflare → Workers & Pages → usnayed-api → Settings → Variables and Secrets добавить `RESEND_API_KEY` и `MAIL_FROM` (подтверждённый домен/адрес отправителя). Без них форма «Забыли пароль?» отвечает вежливым «если email зарегистрирован…», но письмо не отправляется.
2. **Проверить секреты Worker:** `ADMIN_LOGIN`, `ADMIN_PASSWORD`, `TG_TOKEN`, `TG_CHAT_ID` должны остаться. `JWT_SECRET` больше не используется — можно удалить.
3. **Перевыпустить ключи Supabase** проекта `jaotffxttfwkzueivmru` (или удалить проект, если он не нужен) и **сменить пароль администратора**, если он когда-либо был `admin`.
4. **Очистить историю git** от коммитов с ключами и старыми паролями (после перевыпуска ключей).
5. **Сделать `git pull`/обновить локальный проект**, затем через GitHub Desktop закоммитить и запушить изменения (после пуша Cloudflare Pages сам соберёт сайт — проверить `https://usnayed-site.pages.dev/profile.html` и `reset-password.html`).
6. Решить судьбу `srdfgkjavdbaskjdf/` (удалить) и починить старую ссылку `admin-full.html → client.html`.
7. При желании позже: перевести сессии на HttpOnly-cookie, убрать `'unsafe-inline'` из CSP, обновить Three.js и зависимости MEOWK.
