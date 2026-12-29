document.addEventListener('DOMContentLoaded', () => {
  const loginBox = document.getElementById('loginBox');
  const registerBox = document.getElementById('registerBox');
  const userProfile = document.getElementById('userProfile');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const logoutBtn = document.getElementById('logoutBtn');
  const userNameEl = document.getElementById('userName');
  const userEmailEl = document.getElementById('userEmail');
  const userAvatarEl = document.getElementById('userAvatar');
  const editProfileBtn = document.getElementById('editProfileBtn');
  const editProfileForm = document.getElementById('editProfileForm');
  const cancelEditBtn = document.getElementById('cancelEditBtn');
  const updateForm = document.getElementById('updateForm');
  const adminLink = document.getElementById('adminLink');
  const showRegisterBtn = document.getElementById('showRegister');
  const showLoginBtn = document.getElementById('showLogin');

  if (showRegisterBtn) {
    showRegisterBtn.addEventListener('click', (e) => {
      e.preventDefault();
      loginBox.classList.add('hidden');
      registerBox.classList.remove('hidden');
      userProfile.classList.add('hidden');
      generateCaptcha('register');
      if (regCaptchaInput) regCaptchaInput.value = '';
    });
  }

  if (showLoginBtn) {
    showLoginBtn.addEventListener('click', (e) => {
      e.preventDefault();
      loginBox.classList.remove('hidden');
      registerBox.classList.add('hidden');
      userProfile.classList.add('hidden');
      generateCaptcha('login');
      if (loginCaptchaInput) loginCaptchaInput.value = '';
    });
  }

  let currentUser = Store.getUser();
  const toastContainer = document.getElementById('toast-container');

  function showToast(message, type = 'success') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = type === 'success' ? '✓' : '!';
    toast.innerHTML = `<div class="toast-icon">${icon}</div><div>${message}</div>`;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('hiding');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  const captchaCanvas = document.getElementById('captchaCanvas');
  const regCaptchaInput = document.getElementById('regCaptcha');
  const loginCaptchaCanvas = document.getElementById('loginCaptchaCanvas');
  const loginCaptchaInput = document.getElementById('loginCaptcha');
  const captchaCodes = { register: '', login: '' };
  let currentCaptchaCode = '';

  function generateCaptcha(kind = 'register') {
    const canvas = kind === 'login' ? loginCaptchaCanvas : captchaCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);

    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    captchaCodes[kind] = code;
    if (kind === 'register') currentCaptchaCode = code;

    for (let i = 0; i < 100; i++) {
      ctx.fillStyle = `rgba(${Math.random()*100},${Math.random()*100},${Math.random()*100},${Math.random()*0.5})`;
      ctx.beginPath();
      ctx.arc(Math.random()*w, Math.random()*h, Math.random()*2, 0, Math.PI*2);
      ctx.fill();
    }

    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = `rgba(${Math.random()*100},${Math.random()*100},${Math.random()*100}, 0.4)`;
      ctx.lineWidth = Math.random() * 2 + 1;
      ctx.beginPath();
      ctx.moveTo(Math.random()*w, Math.random()*h);
      ctx.bezierCurveTo(Math.random()*w, Math.random()*h, Math.random()*w, Math.random()*h, Math.random()*w, Math.random()*h);
      ctx.stroke();
    }

    for (let i = 0; i < code.length; i++) {
      ctx.save();
      const x = 20 + i * 30 + (Math.random() * 10 - 5);
      const y = 30 + (Math.random() * 10 - 5);
      const angle = (Math.random() * 0.6) - 0.3;
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.font = `bold ${24 + Math.random() * 10}px 'Courier New', monospace`;
      ctx.fillStyle = `rgb(${Math.random()*80},${Math.random()*80},${Math.random()*80})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(code[i], 0, 0);
      ctx.restore();
    }
  }

  function setupCaptcha(kind, canvas, input) {
    if (!canvas) return;
    canvas.addEventListener('click', () => {
      generateCaptcha(kind);
      if (input) input.value = '';
    });
    generateCaptcha(kind);
  }

  setupCaptcha('register', captchaCanvas, regCaptchaInput);
  setupCaptcha('login', loginCaptchaCanvas, loginCaptchaInput);

  function updateUI() {
    if (currentUser) {
      if (loginBox) loginBox.classList.add('hidden');
      if (registerBox) registerBox.classList.add('hidden');
      if (userProfile) userProfile.classList.remove('hidden');

      if (userNameEl) userNameEl.textContent = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Пользователь';
      if (userEmailEl) {
        userEmailEl.textContent = currentUser.email || '';
        userEmailEl.style.display = currentUser.isAdmin ? 'none' : 'block';
      }
      if (userAvatarEl) userAvatarEl.textContent = (currentUser.firstName || 'U').charAt(0).toUpperCase();

      if (adminLink) {
        adminLink.classList.toggle('hidden', !currentUser.isAdmin);
      }

      if (editProfileBtn) {
        editProfileBtn.style.display = currentUser.isAdmin ? 'none' : 'block';
      }
    } else {
      if (loginBox) loginBox.classList.remove('hidden');
      if (registerBox) registerBox.classList.add('hidden');
      if (userProfile) userProfile.classList.add('hidden');
      if (editProfileForm) editProfileForm.classList.add('hidden');
      if (adminLink) adminLink.classList.add('hidden');
    }
  }

  if (editProfileBtn) {
    editProfileBtn.addEventListener('click', () => {
      editProfileForm.classList.remove('hidden');
      document.getElementById('editFirstName').value = currentUser.firstName || '';
      document.getElementById('editLastName').value = currentUser.lastName || '';
      document.getElementById('editEmail').value = currentUser.email || '';
      document.getElementById('editPassword').value = '';

      const emailGroup = document.getElementById('editEmail').closest('.input-group');
      if (emailGroup) {
        emailGroup.style.display = currentUser.isAdmin ? 'none' : 'block';
      }
    });
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', () => editProfileForm.classList.add('hidden'));
  }

  if (updateForm) {
    updateForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const newFirstName = document.getElementById('editFirstName').value.trim();
      const newLastName = document.getElementById('editLastName').value.trim();
      const newEmail = document.getElementById('editEmail').value.trim();
      const newPassword = document.getElementById('editPassword').value;

      if (!currentUser || !currentUser.id) {
        showToast('Ошибка: вы не авторизованы', 'error');
        return;
      }

      const submitBtn = updateForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Сохранение...';

      try {
        const payload = {
          firstName: newFirstName,
          lastName: newLastName,
          email: newEmail,
        };
        if (newPassword) payload.password = newPassword;

        const res = await Store.apiFetch(APP_CONFIG.API_BASE + '/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showToast(err.message || 'Ошибка обновления профиля', 'error');
          return;
        }

        const data = await res.json();

        currentUser = { ...currentUser, ...data.user };
        Store.setUser(currentUser);

        showToast('Данные профиля успешно обновлены!', 'success');
        editProfileForm.classList.add('hidden');
        updateUI();
      } catch (err) {
        console.error(err);
        showToast('Ошибка соединения с сервером', 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  }

  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const firstName = document.getElementById('regFirstName').value.trim();
      const lastName = document.getElementById('regLastName').value.trim();
      const login = document.getElementById('regLogin').value.trim();
      const email = document.getElementById('regEmail').value.trim();
      const password = document.getElementById('regPassword').value;
      const passwordConfirm = document.getElementById('regPasswordConfirm').value;
      const captchaInput = document.getElementById('regCaptcha').value.trim().toUpperCase();

      if (password !== passwordConfirm) return showToast('Пароли не совпадают', 'error');
      if (password.length < 6) return showToast('Пароль должен быть минимум 6 символов', 'error');

      if (captchaInput !== captchaCodes.register) {
        showToast('Неверный код с картинки', 'error');
        generateCaptcha('register');
        document.getElementById('regCaptcha').value = '';
        return;
      }

      const submitBtn = registerForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Регистрация...';

      try {
        const res = await fetch(APP_CONFIG.API_BASE + '/api/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ firstName, lastName, login, email, password }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showToast(err.message || 'Ошибка регистрации', 'error');
          return;
        }

        const data = await res.json();
        Store.setToken(data.token);
        Store.setUser(data.user);
        currentUser = data.user;

        showToast('Регистрация успешна! Добро пожаловать!', 'success');
        updateUI();
      } catch (err) {
        console.error(err);
        showToast('Ошибка соединения с сервером', 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const emailOrLogin = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value;
      const captchaInput = loginCaptchaInput ? loginCaptchaInput.value.trim().toUpperCase() : '';

      if (captchaInput !== captchaCodes.login) {
        showToast('Неверный код с картинки', 'error');
        generateCaptcha('login');
        if (loginCaptchaInput) {
          loginCaptchaInput.value = '';
          loginCaptchaInput.focus();
        }
        return;
      }

      const submitBtn = loginForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Вход...';

      try {
        const res = await fetch(APP_CONFIG.API_BASE + '/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login: emailOrLogin, password }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showToast(err.message || 'Неверный логин или пароль', 'error');
          generateCaptcha('login');
          if (loginCaptchaInput) loginCaptchaInput.value = '';
          return;
        }

        const data = await res.json();
        Store.setToken(data.token);
        Store.setUser(data.user);
        currentUser = data.user;

        showToast('Вы успешно вошли!', 'success');
        updateUI();

        if (data.user.isAdmin) {
          setTimeout(() => { window.location.href = 'admin.html'; }, 400);
        }
      } catch (err) {
        console.error(err);
        showToast('Ошибка соединения с сервером', 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      currentUser = null;
      Store.clearUser();
      Store.clearToken();

      if (window.supabaseClient) {
        try { await window.supabaseClient.auth.signOut(); } catch (e) { console.error(e); }
      }

      showToast('Вы вышли из аккаунта', 'success');
      updateUI();
    });
  }

  const SUPABASE_URL = 'https://jaotffxttfwkzueivmru.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_J0eXhuE8bJd3Vz1eGWxnFQ_JOO1f_p9';

  if (window.supabase && !window.supabaseClient) {
    window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }

  document.querySelectorAll('.social-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!window.supabaseClient) {
        showToast('Ошибка: Библиотека Supabase не загружена.', 'error');
        return;
      }
      try {
        const { error } = await window.supabaseClient.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: 'https://usnayed-site.pages.dev/profile.html' }
        });
        if (error) throw error;
      } catch (err) {
        showToast(`Ошибка входа: ${err.message}`, 'error');
      }
    });
  });

  async function checkSocialSession() {
    if (!window.supabaseClient) return;
    try {
      const { data: { session } } = await window.supabaseClient.auth.getSession();
      if (session && session.user) {
        const user = session.user;
        const email = user.email;
        const name = user.user_metadata.full_name || user.user_metadata.name || 'Пользователь';

        const nameParts = name.split(' ');
        const firstName = nameParts[0] || 'Пользователь';
        const lastName = nameParts[1] || '';


        const res = await fetch(APP_CONFIG.API_BASE + '/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, firstName, lastName })
        });

        if (res.ok) {
          const data = await res.json();
          Store.setToken(data.token);
          Store.setUser(data.user);
          currentUser = data.user;

          if (window.location.hash.includes('access_token')) {
            showToast('Вы успешно вошли через Google!', 'success');
          }
          updateUI();
        } else {
          console.error('Ошибка авторизации через Google на нашем сервере');
          showToast('Ошибка синхронизации профиля Google', 'error');
        }

        if (window.location.hash) window.history.replaceState(null, null, window.location.pathname);
      }
    } catch (err) {
      console.error('Ошибка проверки сессии Google:', err);
    }
  }

  checkSocialSession();
  updateUI();

  document.querySelectorAll('form').forEach(f => {
    f.addEventListener('submit', (e) => {
      if (!e.defaultPrevented) {
        e.preventDefault();
        console.warn('Форма перехвачена глобально.');
      }
    });
  });
});