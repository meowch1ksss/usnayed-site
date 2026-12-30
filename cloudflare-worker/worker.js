/* usnayed-api — Cloudflare Worker API (hardened build, 2026-12-30). */

const DEFAULT_ALLOWED_ORIGINS = 'https://usnayed-site.pages.dev';
const SESSION_TTL_SECONDS = 24 * 60 * 60;
const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;
const RESET_TTL_SECONDS = 30 * 60;
const PBKDF2_ITERATIONS = 100000;
const MAX_BODY_CHARS = 100000;

const enc = new TextEncoder();
const nowSec = () => Math.floor(Date.now() / 1000);

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...headers,
  },
});

function corsFor(request, env) {
  const allowed = String(env.ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS)
    .split(',').map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get('Origin') || '';
  const allowOrigin = allowed.includes(origin) ? origin : (allowed[0] || DEFAULT_ALLOWED_ORIGINS);
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function attachCors(res, cors) {
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
}

async function readJSON(request) {
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > MAX_BODY_CHARS) return null;
  let text;
  try { text = await request.text(); } catch { return null; }
  if (!text || text.length > MAX_BODY_CHARS) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function cleanText(value, max = 200) {
  return String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function clientIp(request) {
  return String(request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown')
    .split(',')[0].trim().slice(0, 64);
}

function bytesToB64(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function b64ToBytes(value) {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function bytesToB64Url(bytes) {
  return bytesToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomToken(byteLength = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return bytesToB64Url(bytes);
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(String(value)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualStr(a, b) {
  const left = String(a);
  const right = String(b);
  const len = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < len; i++) {
    diff |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return diff === 0;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToB64(salt)}$${bytesToB64(new Uint8Array(bits))}`;
}

async function verifyPassword(password, stored) {
  const value = String(stored || '');
  if (!value) return { valid: false, rehash: false };
  if (value.startsWith('pbkdf2_sha256$')) {
    const parts = value.split('$');
    if (parts.length !== 4) return { valid: false, rehash: false };
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 1000000) return { valid: false, rehash: false };
    try {
      const salt = b64ToBytes(parts[2]);
      const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        key,
        256,
      );
      return { valid: timingSafeEqualStr(bytesToB64(new Uint8Array(bits)), parts[3]), rehash: false };
    } catch {
      return { valid: false, rehash: false };
    }
  }
  // Старые аккаунты: одноразовая проверка legacy-пароля и немедленный перевод на хеш.
  return { valid: timingSafeEqualStr(password, value), rehash: true };
}

async function checkRateLimit(env, request, bucket, limit, windowSeconds) {
  const key = `${bucket}:${clientIp(request)}`;
  const now = nowSec();
  const row = await env.DB.prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?').bind(key).first();
  if (!row || Number(row.reset_at) <= now) {
    await env.DB.prepare(
      'INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at',
    ).bind(key, now + windowSeconds).run();
    return { allowed: true, retryAfter: 0 };
  }
  if (Number(row.count) >= limit) {
    return { allowed: false, retryAfter: Math.max(1, Number(row.reset_at) - now) };
  }
  await env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return { allowed: true, retryAfter: 0 };
}

function rateLimited(retryAfter) {
  return json(
    { error: 'rate_limited', message: 'Слишком много попыток. Попробуйте позже.' },
    429,
    { 'Retry-After': String(retryAfter || 60) },
  );
}

async function logAuthEvent(env, request, login, event, reason = '') {
  try {
    await env.DB.prepare(
      'INSERT INTO auth_events (ts, ip, user_agent, login, event, reason) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(
      nowSec(),
      clientIp(request),
      cleanText(request.headers.get('User-Agent') || '', 300),
      cleanText(login || '', 120),
      cleanText(event, 60),
      cleanText(reason, 120),
    ).run();
  } catch (err) {
    console.error('[auth-event]', err?.message || err);
  }
}

async function createSession(env, { userId = null, email = '', isAdmin = false, ttl = SESSION_TTL_SECONDS }) {
  const now = nowSec();
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ? OR revoked_at IS NOT NULL').bind(now).run().catch(() => {});
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, email, is_admin, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
  ).bind(tokenHash, userId, email, isAdmin ? 1 : 0, now, now + ttl).run();
  return token;
}

async function getSession(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token || token.length > 512) return null;
  try {
    const tokenHash = await sha256Hex(token);
    const row = await env.DB.prepare(
      'SELECT token_hash, user_id, email, is_admin, expires_at, revoked_at FROM sessions WHERE token_hash = ?',
    ).bind(tokenHash).first();
    if (!row || row.revoked_at || Number(row.expires_at) <= nowSec()) return null;
    return row;
  } catch (err) {
    console.error('[session]', err?.message || err);
    return null;
  }
}

async function isAdmin(request, env) {
  const session = await getSession(request, env);
  return Boolean(session && Number(session.is_admin) === 1);
}

async function handleRegister(request, env) {
  const rate = await checkRateLimit(env, request, 'register', 5, 3600);
  if (!rate.allowed) {
    await logAuthEvent(env, request, '', 'register_failed', 'rate_limited');
    return rateLimited(rate.retryAfter);
  }

  const body = await readJSON(request);
  if (!body) return json({ error: 'invalid_json' }, 400);

  const firstName = cleanText(body.firstName, 50);
  const lastName = cleanText(body.lastName, 50);
  const login = cleanText(body.login, 50);
  const email = cleanText(body.email, 254).toLowerCase();
  const password = String(body.password ?? '');

  if (!firstName || !lastName || !login || !email || !password) {
    return json({ error: 'missing_fields', message: 'Заполните все обязательные поля' }, 400);
  }
  if (login.length < 3 || login.length > 50) {
    return json({ error: 'invalid_login', message: 'Логин должен быть от 3 до 50 символов' }, 400);
  }
  if (!validEmail(email)) {
    return json({ error: 'invalid_email', message: 'Проверьте правильность email' }, 400);
  }
  if (password.length < 8 || password.length > 128) {
    return json({ error: 'weak_password', message: 'Пароль должен быть от 8 до 128 символов' }, 400);
  }

  const DB = env.DB;
  const existing = await DB.prepare('SELECT id FROM users WHERE login = ? OR lower(email) = ?').bind(login, email).first();
  if (existing) {
    return json({ error: 'user_exists', message: 'Пользователь с таким логином или email уже существует' }, 409);
  }

  const userId = 'USER-' + crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  await DB.prepare(
    'INSERT INTO users (id, firstName, lastName, login, email, password, isAdmin) VALUES (?, ?, ?, ?, ?, ?, 0)',
  ).bind(userId, firstName, lastName, login, email, passwordHash).run();

  const token = await createSession(env, { userId, email, isAdmin: false });
  await logAuthEvent(env, request, login, 'register_success', '');

  return json({
    token,
    user: { id: userId, firstName, lastName, login, email, isAdmin: false },
  }, 201);
}

async function handleLogin(request, env) {
  const rate = await checkRateLimit(env, request, 'login', 10, 15 * 60);
  if (!rate.allowed) {
    await logAuthEvent(env, request, '', 'login_failed', 'rate_limited');
    return rateLimited(rate.retryAfter);
  }

  const body = await readJSON(request);
  if (!body) return json({ error: 'invalid_json' }, 400);
  const login = cleanText(body.login, 120);
  const password = String(body.password ?? '');
  if (!login || !password) return json({ error: 'unauthorized', message: 'Неверный логин/email или пароль' }, 401);

  if (env.ADMIN_LOGIN && env.ADMIN_PASSWORD && login === String(env.ADMIN_LOGIN) && timingSafeEqualStr(password, String(env.ADMIN_PASSWORD))) {
    const token = await createSession(env, { userId: null, email: 'admin', isAdmin: true, ttl: ADMIN_SESSION_TTL_SECONDS });
    await logAuthEvent(env, request, login, 'admin_login_success', '');
    return json({
      token,
      user: { firstName: 'Администратор', lastName: '', email: '', login: 'admin', isAdmin: true },
    });
  }

  const DB = env.DB;
  const user = await DB.prepare('SELECT * FROM users WHERE login = ? OR lower(email) = ? LIMIT 1')
    .bind(login, login.toLowerCase()).first();
  if (!user) {
    await logAuthEvent(env, request, login, 'login_failed', 'unknown_user');
    return json({ error: 'unauthorized', message: 'Неверный логин/email или пароль' }, 401);
  }

  const verified = await verifyPassword(password, user.password);
  if (!verified.valid) {
    await logAuthEvent(env, request, login, 'login_failed', 'bad_credentials');
    return json({ error: 'unauthorized', message: 'Неверный логин/email или пароль' }, 401);
  }

  if (verified.rehash) {
    // Не блокируем вход, если перехеширование не удалось: следующий вход повторит попытку.
    try {
      const upgraded = await hashPassword(password);
      await DB.prepare('UPDATE users SET password = ? WHERE id = ?').bind(upgraded, user.id).run();
    } catch (err) {
      console.error('[rehash]', err?.message || err);
    }
  }

  const token = await createSession(env, { userId: user.id, email: String(user.email || '').toLowerCase(), isAdmin: false });
  await logAuthEvent(env, request, login, 'login_success', '');

  return json({
    token,
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      login: user.login,
      email: user.email,
      isAdmin: false,
    },
  });
}

async function handleLogout(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token) {
      try {
        const tokenHash = await sha256Hex(token);
        await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
          .bind(nowSec(), tokenHash).run();
      } catch (err) {
        console.error('[logout]', err?.message || err);
      }
    }
  }
  return json({ success: true });
}

async function handleForgotPassword(request, env) {
  const rate = await checkRateLimit(env, request, 'forgot', 5, 60 * 60);
  if (!rate.allowed) return rateLimited(rate.retryAfter);
  const body = await readJSON(request);
  if (!body) return json({ error: 'invalid_json' }, 400);
  const email = cleanText(body.email, 254).toLowerCase();
  const generic = { success: true, message: 'Если такой email зарегистрирован, мы отправим ссылку для сброса пароля.' };
  if (!validEmail(email)) return json(generic);

  const user = await env.DB.prepare('SELECT id, email, login FROM users WHERE lower(email) = ? LIMIT 1').bind(email).first();
  if (!user) {
    await logAuthEvent(env, request, email, 'password_reset_requested', 'no_user');
    return json(generic);
  }

  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = nowSec();
  try {
    await env.DB.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL').bind(now, user.id).run();
    await env.DB.prepare(
      'INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)',
    ).bind('PRT-' + crypto.randomUUID(), user.id, tokenHash, now + RESET_TTL_SECONDS, now).run();
  } catch (err) {
    console.error('[forgot-password]', err?.message || err);
    return json(generic);
  }

  const resetUrl = `https://usnayed-site.pages.dev/reset-password.html?token=${encodeURIComponent(token)}`;
  if (env.RESEND_API_KEY && env.MAIL_FROM) {
    try {
      const mailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: env.MAIL_FROM,
          to: [user.email],
          subject: 'Сброс пароля — У нас обед',
          text: `Здравствуйте! Ссылка для сброса пароля действует 30 минут и может быть использована один раз:\n${resetUrl}\nЕсли вы не запрашивали сброс, ничего делать не нужно.`,
        }),
      });
      if (!mailRes.ok) console.error('[forgot-password] email provider status', mailRes.status);
    } catch (err) {
      console.error('[forgot-password] email send failed', err?.message || err);
    }
  } else {
    console.warn('[forgot-password] RESEND_API_KEY/MAIL_FROM не настроены — письмо не отправлено');
  }

  await logAuthEvent(env, request, email, 'password_reset_requested', '');
  return json(generic);
}

async function handleResetPassword(request, env) {
  const rate = await checkRateLimit(env, request, 'reset', 5, 15 * 60);
  if (!rate.allowed) return rateLimited(rate.retryAfter);
  const body = await readJSON(request);
  if (!body) return json({ error: 'invalid_json' }, 400);
  const token = cleanText(body.token, 300);
  const newPassword = String(body.password ?? '');
  if (!token || newPassword.length < 8 || newPassword.length > 128) {
    return json({ error: 'invalid_request', message: 'Пароль должен быть от 8 до 128 символов' }, 400);
  }

  const now = nowSec();
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    'SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ? LIMIT 1',
  ).bind(tokenHash).first();
  if (!row || row.used_at || Number(row.expires_at) <= now) {
    return json({ error: 'invalid_token', message: 'Ссылка для сброса недействительна или истекла' }, 400);
  }

  const user = await env.DB.prepare('SELECT id FROM users WHERE id = ? LIMIT 1').bind(row.user_id).first();
  if (!user) return json({ error: 'invalid_token', message: 'Ссылка для сброса недействительна или истекла' }, 400);

  const passwordHash = await hashPassword(newPassword);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password = ? WHERE id = ?').bind(passwordHash, row.user_id),
    env.DB.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').bind(now, row.id),
    env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(now, row.user_id),
  ]);
  await logAuthEvent(env, request, '', 'password_reset_success', '');
  return json({ success: true, message: 'Пароль обновлён. Теперь можно войти.' });
}

async function handleProfileUpdate(request, env) {
  const session = await getSession(request, env);
  if (!session || Number(session.is_admin) === 1 || !session.user_id) return json({ error: 'unauthorized' }, 401);
  const rate = await checkRateLimit(env, request, 'profile_update', 60, 60 * 60);
  if (!rate.allowed) return rateLimited(rate.retryAfter);

  const body = await readJSON(request);
  if (!body) return json({ error: 'invalid_json' }, 400);

  const firstName = cleanText(body.firstName, 50);
  const lastName = cleanText(body.lastName, 50);
  const email = cleanText(body.email, 254).toLowerCase();
  const newPassword = String(body.password ?? '');
  if (!firstName || !lastName || !validEmail(email)) {
    return json({ error: 'invalid_fields', message: 'Проверьте имя, фамилию и email' }, 400);
  }
  if (newPassword && (newPassword.length < 8 || newPassword.length > 128)) {
    return json({ error: 'weak_password', message: 'Пароль должен быть от 8 до 128 символов' }, 400);
  }

  const DB = env.DB;
  const userId = session.user_id;
  const existing = await DB.prepare('SELECT id FROM users WHERE lower(email) = ? AND id != ?').bind(email, userId).first();
  if (existing) return json({ error: 'email_taken', message: 'Этот email уже занят другим пользователем' }, 409);

  if (newPassword) {
    const passwordHash = await hashPassword(newPassword);
    await DB.prepare('UPDATE users SET firstName = ?, lastName = ?, email = ?, password = ? WHERE id = ?')
      .bind(firstName, lastName, email, passwordHash, userId).run();
    await DB.prepare('UPDATE sessions SET email = ? WHERE user_id = ?').bind(email, userId).run();
    await DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND token_hash != ? AND revoked_at IS NULL')
      .bind(nowSec(), userId, session.token_hash).run();
    await logAuthEvent(env, request, email, 'password_changed', '');
  } else {
    await DB.prepare('UPDATE users SET firstName = ?, lastName = ?, email = ? WHERE id = ?')
      .bind(firstName, lastName, email, userId).run();
    await DB.prepare('UPDATE sessions SET email = ? WHERE user_id = ?').bind(email, userId).run();
  }

  return json({ success: true, user: { id: userId, firstName, lastName, email, isAdmin: false } });
}

async function handleReviews(request, url, env) {
  const DB = env.DB;
  const path = url.pathname;
  if (request.method === 'POST' && path === '/api/reviews') {
    const rate = await checkRateLimit(env, request, 'review_post', 10, 60 * 60);
    if (!rate.allowed) return rateLimited(rate.retryAfter);
    const body = await readJSON(request);
    if (!body) return json({ error: 'invalid_json' }, 400);
    const name = cleanText(body.name, 100);
    const text = cleanText(body.text, 2000);
    if (!name || !text) return json({ error: 'name_and_text_required' }, 400);
    const id = 'REV-' + crypto.randomUUID();
    const date = new Date().toISOString();
    await DB.prepare("INSERT INTO reviews (id, name, text, date, status) VALUES (?, ?, ?, ?, 'pending')").bind(id, name, text, date).run();
    return json({ success: true, id }, 201);
  }
  if (request.method === 'GET' && path === '/api/reviews') {
    const status = url.searchParams.get('status');
    if (!status || status === 'approved') {
      const { results } = await DB.prepare("SELECT id, name, text, date FROM reviews WHERE status = 'approved' ORDER BY date DESC LIMIT 100").all();
      return json(results);
    }
    if (!(await isAdmin(request, env))) return json({ error: 'unauthorized' }, 401);
    if (status === 'all') {
      const { results } = await DB.prepare('SELECT * FROM reviews ORDER BY date DESC LIMIT 500').all();
      return json(results);
    }
    if (!['pending', 'rejected'].includes(status)) return json({ error: 'invalid_status' }, 400);
    const { results } = await DB.prepare('SELECT * FROM reviews WHERE status = ? ORDER BY date DESC LIMIT 500').bind(status).all();
    return json(results);
  }
  if (request.method === 'PUT' && path.startsWith('/api/reviews/')) {
    if (!(await isAdmin(request, env))) return json({ error: 'unauthorized' }, 401);
    const id = decodeURIComponent(path.split('/').pop() || '');
    if (!id) return json({ error: 'missing_id' }, 400);
    const body = await readJSON(request);
    const status = body?.status;
    if (!['approved', 'rejected', 'pending'].includes(status)) return json({ error: 'invalid_status' }, 400);
    if (status === 'rejected') {
      const r = await DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run();
      if (r.meta.changes === 0) return json({ error: 'not_found' }, 404);
    } else {
      const r = await DB.prepare('UPDATE reviews SET status = ? WHERE id = ?').bind(status, id).run();
      if (r.meta.changes === 0) return json({ error: 'not_found' }, 404);
    }
    return json({ success: true, id, status });
  }
  if (request.method === 'DELETE' && path.startsWith('/api/reviews/')) {
    if (!(await isAdmin(request, env))) return json({ error: 'unauthorized' }, 401);
    const id = decodeURIComponent(path.split('/').pop() || '');
    if (!id) return json({ error: 'missing_id' }, 400);
    const r = await DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run();
    if (r.meta.changes === 0) return json({ error: 'not_found' }, 404);
    return json({ success: true, id });
  }
  return json({ error: 'method_not_allowed' }, 405);
}

function parseWeightGrams(value) {
  const text = String(value || '');
  const nums = text.match(/\d+(?:[.,]\d+)?/g);
  if (!nums) return 0;
  const sum = nums.reduce((acc, v) => acc + parseFloat(v.replace(',', '.')), 0);
  return /кг|kg/i.test(text) ? sum * 1000 : sum;
}

function formatWeight(grams) {
  const rounded = Math.round(grams);
  if (rounded >= 1000) return `${(rounded / 1000).toFixed(2).replace('.', ',')} кг`;
  return `${rounded} г`;
}

async function computeOrderItems(env, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 100) return { error: 'invalid_items' };
  const quantities = new Map();
  for (const raw of rawItems) {
    const id = cleanText(raw && raw.id, 64);
    const qty = Number(raw && raw.qty);
    if (!id || !Number.isInteger(qty) || qty < 1 || qty > 99) return { error: 'invalid_items' };
    const nextQty = (quantities.get(id) || 0) + qty;
    if (nextQty > 99) return { error: 'invalid_items' };
    quantities.set(id, nextQty);
  }
  const ids = [...quantities.keys()];
  const placeholders = ids.map(() => '?').join(',');
  const { results } = await env.DB.prepare(`SELECT id, name, price, weight FROM products WHERE id IN (${placeholders})`).bind(...ids).all();
  const byId = new Map((results || []).map((row) => [String(row.id), row]));
  const items = [];
  let total = 0;
  let grams = 0;
  for (const [id, qty] of quantities) {
    const product = byId.get(id);
    if (!product) return { error: 'unknown_item' };
    const price = Number(product.price);
    if (!Number.isFinite(price) || price < 0) return { error: 'invalid_price' };
    total += Math.round(price) * qty;
    grams += parseWeightGrams(product.weight) * qty;
    items.push({ id: product.id, name: product.name, qty, price: Math.round(price) });
  }
  return { items, total, weight: formatWeight(grams) };
}

async function handleOrders(request, url, env, ctx) {
  const DB = env.DB;

  if (request.method === 'POST' && url.pathname === '/api/orders') {
    const rate = await checkRateLimit(env, request, 'order_post', 30, 60 * 60);
    if (!rate.allowed) return rateLimited(rate.retryAfter);
    const body = await readJSON(request);
    if (!body) return json({ error: 'invalid_json' }, 400);

    const session = await getSession(request, env);
    const userSession = session && Number(session.is_admin) === 0 && session.user_id ? session : null;
    const computed = await computeOrderItems(env, body.items);
    if (computed.error) return json({ error: computed.error, message: 'Состав заказа устарел или указан неверно. Обновите корзину.' }, 400);

    const name = cleanText(body.name, 200);
    const phone = cleanText(body.phone, 50);
    const bodyEmail = cleanText(body.email, 254).toLowerCase();
    const email = userSession ? String(userSession.email || '').toLowerCase() : bodyEmail;
    const userId = userSession ? String(userSession.user_id) : null;
    const userEmail = userSession ? String(userSession.email || '').toLowerCase() : email;
    const city = cleanText(body.city, 100);
    const address = cleanText(body.address, 500);
    const comment = cleanText(body.comment, 1000);
    const deliveryTime = cleanText(body.deliveryTime, 100);
    const deliveryMethod = body.deliveryMethod === 'pickup' ? 'pickup' : 'courier';
    const payerType = body.payerType === 'Юр. лицо' ? 'Юр. лицо' : 'Физ. лицо';
    const paymentMethod = ['cash', 'sber', 'bank'].includes(body.paymentMethod) ? body.paymentMethod : (payerType === 'Юр. лицо' ? 'bank' : 'cash');

    if (!name || !phone || !city || (deliveryMethod === 'courier' && !address)) {
      return json({ error: 'missing_fields', message: 'Проверьте имя, телефон, город и адрес доставки' }, 400);
    }
    if (email && !validEmail(email)) return json({ error: 'invalid_email', message: 'Проверьте email' }, 400);

    const rawCompany = body.companyData && typeof body.companyData === 'object' ? body.companyData : null;
    const companyData = rawCompany ? JSON.stringify({
      legalAddress: cleanText(rawCompany.legalAddress, 500),
      inn: cleanText(rawCompany.inn, 20),
      kpp: cleanText(rawCompany.kpp, 20),
      fax: cleanText(rawCompany.fax, 50),
      contactPerson: cleanText(rawCompany.contactPerson, 100),
    }) : null;

    const id = 'ORD-' + Date.now() + '-' + randomToken(4).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6);
    const number = 'ORD-' + Date.now().toString().slice(-7) + Math.floor(Math.random() * 90 + 10);
    const date = new Date().toISOString();
    const status = 'Принят';
    const items = computed.items;

    await DB.prepare(
      'INSERT INTO orders (id, number, name, phone, email, user_email, user_id, city, address, comment, delivery_time, weight, total, date, status, items_json, delivery_method, payer_type, payment_method, company_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(id, number, name, phone, email, userEmail, userId, city, address, comment, deliveryTime, computed.weight, computed.total, date, status, JSON.stringify(items), deliveryMethod, payerType, paymentMethod, companyData).run();

    if (ctx && ctx.waitUntil) {
      ctx.waitUntil(notifyTelegram(env, {
        number, name, phone, email, city, address, comment, deliveryTime,
        weight: computed.weight, total: computed.total, date, items, deliveryMethod, payerType, paymentMethod,
        companyData: rawCompany,
      }));
    }

    return json({ success: true, id, number, total: computed.total, weight: computed.weight }, 201);
  }

  if (request.method === 'GET' && url.pathname === '/api/orders') {
    const session = await getSession(request, env);
    if (!session) return json({ error: 'unauthorized' }, 401);

    let query;
    let params = [];
    if (Number(session.is_admin) === 1) {
      const filterEmail = cleanText(url.searchParams.get('email') || '', 254).toLowerCase();
      query = 'SELECT * FROM orders';
      if (filterEmail) {
        query += ' WHERE lower(email) = ? OR lower(user_email) = ?';
        params = [filterEmail, filterEmail];
      }
      query += ' ORDER BY date DESC LIMIT 500';
    } else {
      const email = String(session.email || '').toLowerCase();
      query = 'SELECT * FROM orders WHERE user_id = ? OR lower(email) = ? OR lower(user_email) = ? ORDER BY date DESC LIMIT 500';
      params = [session.user_id, email, email];
    }

    const { results } = await DB.prepare(query).bind(...params).all();
    const parsed = (results || []).map((o) => {
      const { items_json, company_data, ...rest } = o;
      return { ...rest, items: safeParse(items_json, []), companyData: safeParse(company_data, null) };
    });
    return json(parsed);
  }

  if (request.method === 'DELETE' && url.pathname === '/api/orders') {
    if (!(await isAdmin(request, env))) return json({ error: 'unauthorized' }, 401);
    await DB.prepare('DELETE FROM orders').run();
    return json({ success: true, message: 'История заказов очищена' });
  }

  return json({ error: 'method_not_allowed' }, 405);
}

function safeParse(value, fallback) {
  try { return JSON.parse(value); } catch { return fallback; }
}

function escapeTg(value) {
  return String(value ?? '').replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
}

async function notifyTelegram(env, order) {
  if (!env.TG_TOKEN || !env.TG_CHAT_ID) return;
  const createdAt = new Date(order.date).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' });
  const itemsText = Array.isArray(order.items)
    ? order.items.map((i) => `• ${escapeTg(i.name)} — ${Number(i.qty) || 0} шт.`).join('\n')
    : '';
  const deliveryText = order.deliveryMethod === 'pickup' ? '🏃 Самовывоз' : '🚚 Курьером';
  let paymentText = '💵 Наличные';
  if (order.paymentMethod === 'sber') paymentText = '💳 Сбербанк (перевод)';
  if (order.paymentMethod === 'bank') paymentText = '🏦 Банковский перевод';

  let clientBlock;
  if (order.payerType === 'Юр. лицо' && order.companyData && typeof order.companyData === 'object') {
    const c = order.companyData;
    clientBlock = `👤 <b>Клиент (Юр. лицо):</b>
🏢 Компания: <b>${escapeTg(order.name || '—')}</b>
📍 Юр. адрес: ${escapeTg(c.legalAddress || '—')}
🔢 ИНН: ${escapeTg(c.inn || '—')}
🔢 КПП: ${escapeTg(c.kpp || '—')}
📞 Телефон: <b>${escapeTg(order.phone || '—')}</b>
📠 Факс: ${escapeTg(c.fax || '—')}
📧 Почта: <b>${escapeTg(order.email || '—')}</b>
👤 Контактное лицо: ${escapeTg(c.contactPerson || '—')}`;
  } else {
    clientBlock = `👤 <b>Клиент (Физ. лицо):</b>
👤 <b>${escapeTg(order.name || '—')}</b>
📞 <b>${escapeTg(order.phone || '—')}</b>
📧 <b>${escapeTg(order.email || '—')}</b>`;
  }

  const addressBlock = order.deliveryMethod === 'pickup'
    ? `📍 <b>Доставка:</b> ${deliveryText}\nг. <b>${escapeTg(order.city || '—')}</b>`
    : `📍 <b>Доставка:</b> ${deliveryText}\nг. <b>${escapeTg(order.city || '—')}</b>\n<b>${escapeTg(order.address || '—')}</b>`;
  const commentBlock = order.comment ? `\n💬 <b>Комментарий:</b> ${escapeTg(order.comment)}` : '';

  const text = `🛍 <b>Новый заказ!</b>
━━━━━━━━━━━━━━━
🆔 ID: <b>${escapeTg(order.number)}</b>
💰 Сумма: <b>${Number(order.total) || 0} ₽</b>
⚖️ Вес: <b>${escapeTg(order.weight || '—')}</b>

📋 <b>Состав заказа:</b>
${itemsText || '—'}

${clientBlock}

${addressBlock}${commentBlock}

💳 <b>Оплата:</b> ${paymentText}
⏰ <b>Время доставки:</b> <b>${escapeTg(order.deliveryTime || '—')}</b>
━━━━━━━━━━━━━━━
🕒 ${escapeTg(createdAt)}`;

  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: String(env.TG_CHAT_ID).trim(), text, parse_mode: 'HTML' }),
    });
    if (!res.ok) console.error('TG_API_ERROR', res.status);
  } catch (err) {
    console.error('TG_FETCH_ERROR', err?.message || err);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = corsFor(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    try {
      const method = request.method;
      const path = url.pathname;
      let res;

      if (path === '/api/register' && method === 'POST') {
        res = await handleRegister(request, env);
      } else if (path === '/api/login' && method === 'POST') {
        res = await handleLogin(request, env);
      } else if (path === '/api/logout' && method === 'POST') {
        res = await handleLogout(request, env);
      } else if (path === '/api/auth/google') {
        res = json({ error: 'google_auth_disabled', message: 'Вход через Google временно отключён.' }, 410);
      } else if (path === '/api/password/forgot' && method === 'POST') {
        res = await handleForgotPassword(request, env);
      } else if (path === '/api/password/reset' && method === 'POST') {
        res = await handleResetPassword(request, env);
      } else if (path === '/api/profile' && method === 'PUT') {
        res = await handleProfileUpdate(request, env);
      } else if (path === '/api/reviews' || path.startsWith('/api/reviews/')) {
        res = await handleReviews(request, url, env);
      } else if (path === '/api/orders') {
        res = await handleOrders(request, url, env, ctx);
      } else {
        res = json({ error: 'not_found' }, 404);
      }

      return attachCors(res, cors);
    } catch (err) {
      console.error('[worker]', err?.stack || err?.message || err);
      return attachCors(json({ error: 'internal' }, 500), cors);
    }
  },
};
