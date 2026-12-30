document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('resetPasswordForm');
  const passwordInput = document.getElementById('resetPassword');
  const confirmInput = document.getElementById('resetPasswordConfirm');
  const messageEl = document.getElementById('resetMessage');
  const submitBtn = form ? form.querySelector('button[type="submit"]') : null;

  const params = new URLSearchParams(window.location.search);
  const token = (params.get('token') || '').trim();

  function setMessage(text, type) {
    if (!messageEl) return;
    messageEl.textContent = text;
    messageEl.className = `reset-message ${type || ''}`.trim();
  }

  if (!token) {
    setMessage('Ссылка для сброса пароля неполная или устарела. Запросите новую на странице профиля.', 'error');
    if (form) form.classList.add('hidden');
    return;
  }

  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = passwordInput.value;
    const confirm = confirmInput.value;

    if (password.length < 8) {
      setMessage('Пароль должен быть минимум 8 символов.', 'error');
      return;
    }
    if (password !== confirm) {
      setMessage('Пароли не совпадают.', 'error');
      return;
    }

    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Сохранение...';
    setMessage('', '');

    try {
      const res = await fetch(window.APP_CONFIG.API.passwordReset, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.message || 'Не удалось обновить пароль. Запросите новую ссылку.', 'error');
        return;
      }
      form.reset();
      form.classList.add('hidden');
      setMessage(data.message || 'Пароль обновлён. Теперь можно войти.', 'success');
      const link = document.getElementById('resetLoginLink');
      if (link) link.classList.remove('hidden');
    } catch (err) {
      console.error(err);
      setMessage('Ошибка соединения с сервером. Попробуйте ещё раз.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  });
});
