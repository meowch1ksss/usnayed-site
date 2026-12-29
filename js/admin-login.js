(function () {
  "use strict";
  const form = document.querySelector("[data-admin-login]");
  const errorBox = document.querySelector("[data-login-error]");
  if (!form) return;
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    if (errorBox) errorBox.hidden = true;
    try {
      const values = Object.fromEntries(new FormData(form));
      const response = await fetch("/api/auth/login", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(values) });
      if (!response.ok) {
        let detail = "";
        try { const data = await response.json(); detail = data && data.detail ? " [" + data.detail + "]" : ""; } catch (e) {}
        throw new Error((response.status === 429 ? "Слишком много попыток. Подождите 15 минут и повторите." : "Email или пароль не подошёл.") + detail);
      }
      window.location.replace("/admin");
    } catch (error) {
      if (errorBox) { errorBox.textContent = error.message || "Не удалось войти. Попробуйте позже."; errorBox.hidden = false; }
    } finally { button.disabled = false; }
  });
})();
