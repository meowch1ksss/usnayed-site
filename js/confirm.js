(function () {
  "use strict";
  if (window.meowkConfirm) return;

  var CSS =
    ".meowk-confirm{position:fixed;inset:0;margin:auto;width:min(420px,calc(100% - 32px));max-height:calc(100dvh - 40px);padding:0;border:1px solid rgba(255,255,255,.14);border-radius:18px;background:#24231d;color:#f1ede1;box-shadow:0 30px 80px rgba(0,0,0,.55);overflow:auto;}" +
    ".meowk-confirm::backdrop{background:rgba(10,10,7,.62);}" +
    ".meowk-confirm__body{padding:22px;display:grid;gap:18px;font:15px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;}" +
    ".meowk-confirm__text{margin:0;}" +
    ".meowk-confirm__actions{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;}" +
    ".meowk-confirm__btn{appearance:none;border:1px solid rgba(255,255,255,.22);background:transparent;color:#f1ede1;padding:9px 16px;border-radius:999px;font:inherit;font-size:14px;cursor:pointer;}" +
    ".meowk-confirm__btn:hover{border-color:rgba(255,255,255,.45);}" +
    ".meowk-confirm__btn--ok{background:#96a46b;border-color:#96a46b;color:#1b1a14;font-weight:700;}" +
    ".meowk-confirm__btn--ok:hover{background:#a8b87a;}";

  function injectCss() {
    if (document.getElementById("meowk-confirm-styles")) return;
    var style = document.createElement("style");
    style.id = "meowk-confirm-styles";
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  window.meowkConfirm = function (message, options) {
    var opts = options || {};
    injectCss();
    return new Promise(function (resolve) {
      var dialog = document.createElement("dialog");
      dialog.className = "meowk-confirm";
      dialog.innerHTML =
        '<div class="meowk-confirm__body">' +
        '<p class="meowk-confirm__text"></p>' +
        '<div class="meowk-confirm__actions">' +
        '<button class="meowk-confirm__btn" type="button" data-cancel></button>' +
        '<button class="meowk-confirm__btn meowk-confirm__btn--ok" type="button" data-ok></button>' +
        "</div></div>";
      dialog.querySelector(".meowk-confirm__text").textContent = message || "";
      var ok = dialog.querySelector("[data-ok]");
      var cancel = dialog.querySelector("[data-cancel]");
      ok.textContent = opts.okText || "Подтвердить";
      cancel.textContent = opts.cancelText || "Отмена";

      var done = false;
      function close(result) {
        if (done) return;
        done = true;
        if (dialog.open) dialog.close();
        dialog.remove();
        resolve(result);
      }
      ok.addEventListener("click", function () { close(true); });
      cancel.addEventListener("click", function () { close(false); });
      dialog.addEventListener("cancel", function (event) { event.preventDefault(); close(false); });
      dialog.addEventListener("click", function (event) { if (event.target === dialog) close(false); });

      document.body.appendChild(dialog);
      if (typeof dialog.showModal === "function") dialog.showModal();
      else close(false);
    });
  };
})();
