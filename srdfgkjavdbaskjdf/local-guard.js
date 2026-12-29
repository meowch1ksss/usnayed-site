(function () {
  "use strict";

  if (location.protocol !== "file:") return;

  var banner = null;
  var flashTimer = 0;

  var CSS =
    ".local-guard{position:fixed;left:16px;bottom:16px;z-index:10000;display:flex;gap:16px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;max-width:min(560px,calc(100% - 32px));padding:14px 16px;border:1px solid rgba(255,255,255,.16);border-radius:16px;background:#24231d;color:#f1ede1;box-shadow:0 24px 60px rgba(0,0,0,.55);font:13px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;}" +
    ".local-guard b{display:block;font-size:14px;margin-bottom:4px;}" +
    ".local-guard p{margin:0;color:#b9b3a3;}" +
    ".local-guard__actions{display:flex;gap:8px;flex-wrap:wrap;}" +
    ".local-guard__btn{appearance:none;border:1px solid rgba(255,255,255,.22);background:transparent;color:#f1ede1;padding:7px 12px;border-radius:999px;font:inherit;font-size:12.5px;cursor:pointer;}" +
    ".local-guard__btn:hover{border-color:rgba(255,255,255,.45);}" +
    ".local-guard.is-flash{animation:localGuardFlash .45s ease 2;}" +
    "@keyframes localGuardFlash{0%,100%{box-shadow:0 24px 60px rgba(0,0,0,.55);}50%{box-shadow:0 0 0 4px rgba(194,124,96,.45);}}" +
    ".local-guard-on a:not(.local-guard__btn),.local-guard-on button:not(.local-guard__btn),.local-guard-on input,.local-guard-on select,.local-guard-on textarea,.local-guard-on form,.local-guard-on [role='button']{pointer-events:none !important;opacity:.5;filter:grayscale(.4);}";

  function injectCss() {
    if (document.getElementById("local-guard-styles")) return;
    var style = document.createElement("style");
    style.id = "local-guard-styles";
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureBanner() {
    if (banner && banner.isConnected) return banner;
    injectCss();
    banner = document.createElement("div");
    banner.className = "local-guard";
    banner.setAttribute("role", "alert");
    banner.innerHTML =
      '<div><b>Сайт открыт локально (file://)</b>' +
      "<p>Кабинет, заявки, отзывы, 2FA, админка и кнопки отключены. Откройте сайт по https-адресу. Защиту можно выключить только в админке сайта.</p></div>" +
      '<div class="local-guard__actions">' +
      '<button class="local-guard__btn" type="button" data-local-guard-dismiss>Понятно</button>' +
      "</div>";
    banner.querySelector("[data-local-guard-dismiss]").addEventListener("click", function () {
      if (banner) banner.remove();
      banner = null;
    });
    document.body.appendChild(banner);
    return banner;
  }

  function flashBanner() {
    var el = ensureBanner();
    if (!el) return;
    el.classList.remove("is-flash");
    void el.offsetWidth;
    el.classList.add("is-flash");
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(function () { if (el) el.classList.remove("is-flash"); }, 1000);
  }

  document.documentElement.classList.add("local-guard-on");

  document.addEventListener("submit", function (event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    flashBanner();
  }, true);

  document.addEventListener("click", function (event) {
    var target = event.target;
    if (target && target.closest && target.closest(".local-guard")) return;
    var interactive = target && target.closest ? target.closest("a[href],button,input,select,textarea,form,[role='button']") : null;
    if (interactive) {
      event.preventDefault();
      event.stopImmediatePropagation();
      flashBanner();
    }
  }, true);

  var nativeFetch = window.fetch;
  if (typeof nativeFetch === "function") {
    window.fetch = function () {
      return Promise.reject(new Error("local_guard"));
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { ensureBanner(); });
  } else {
    ensureBanner();
  }
})();
