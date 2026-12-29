(function () {
  "use strict";
  if (window.__csReady) return;
  window.__csReady = true;

  var CSS = [
    ".cs{position:relative;display:block;width:100%;}",
    ".cs>.cs-native{position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none;margin:0;}",
    ".cs-btn{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 14px;background:var(--bg,#15161c);border:1px solid var(--line,#2a2d36);border-radius:12px;color:var(--ink,var(--text,#e7eaf2));font:inherit;font-size:14px;text-align:left;cursor:pointer;line-height:1.2;transition:border-color .16s ease;}",
    ".cs-btn:focus-visible{outline:2px solid var(--accent,#6fbf73);outline-offset:2px;}",
    ".cs-btn__label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".cs-btn__caret{opacity:.65;font-size:10px;flex:0 0 auto;transition:transform .16s ease;}",
    ".cs-btn[aria-expanded='true']{border-color:var(--accent,#6fbf73);}",
    ".cs-btn[aria-expanded='true'] .cs-btn__caret{transform:rotate(180deg);}",
    ".field__select:has(.cs)::after{display:none;}",
    ".cs-menu{position:fixed;background:var(--bg,#15161c);border:1px solid var(--line,#2a2d36);border-radius:10px;padding:6px;z-index:1000;max-height:280px;overflow:auto;box-shadow:0 18px 46px rgba(0,0,0,.45);opacity:0;transform:translateY(-6px);pointer-events:none;transition:opacity .16s ease,transform .16s ease;}",
    ".cs-menu.is-open{opacity:1;transform:none;pointer-events:auto;}",
    ".cs-opt{padding:10px 12px;border-radius:8px;color:var(--ink,var(--text,#e7eaf2));font:inherit;font-size:14px;cursor:pointer;}",
    ".cs-opt:hover,.cs-opt.is-active{background:rgba(127,127,127,.18);}",
    ".cs-opt.is-active::after{content:'✓';float:right;opacity:.8;}"
  ].join("");

  function injectCss() {
    if (document.getElementById("cs-styles")) return;
    var style = document.createElement("style");
    style.id = "cs-styles";
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function labelOf(opt) {
    var text = opt ? opt.textContent : "";
    text = text || "";
    return window.apTranslate ? window.apTranslate(text) : text;
  }

  function closeAllMenus() {
    Array.prototype.forEach.call(document.querySelectorAll(".cs-menu.is-open"), function (m) {
      m.classList.remove("is-open");
    });
  }

  function enhance(select) {
    if (!select || select.dataset.csReady === "1") return;
    select.dataset.csReady = "1";

    var wrap = document.createElement("span");
    wrap.className = "cs";
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add("cs-native");
    select.setAttribute("aria-hidden", "true");
    select.tabIndex = -1;

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cs-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    var label = document.createElement("span");
    label.className = "cs-btn__label";
    var caret = document.createElement("span");
    caret.className = "cs-btn__caret";
    caret.textContent = "\u25BE";
    btn.appendChild(label);
    btn.appendChild(caret);
    wrap.appendChild(btn);

    // Меню живёт в body: так его не обрезает overflow и не ломает
    // containing block от transform/translate/scale у .reveal.
    var menu = document.createElement("div");
    menu.className = "cs-menu";
    menu.setAttribute("role", "listbox");
    document.body.appendChild(menu);
    select.__csMenu = menu;
    var activeIndex = -1;

    function syncLabel() {
      label.textContent = labelOf(select.options[select.selectedIndex]);
    }

    function buildMenu() {
      menu.replaceChildren();
      Array.prototype.forEach.call(select.options, function (opt, i) {
        var item = document.createElement("div");
        item.className = "cs-opt" + (i === select.selectedIndex ? " is-active" : "");
        item.setAttribute("role", "option");
        item.textContent = labelOf(opt);
        item.addEventListener("click", function () {
          select.value = opt.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          syncLabel();
          close();
          btn.focus();
        });
        menu.appendChild(item);
      });
    }

    function position() {
      var r = btn.getBoundingClientRect();
      var width = r.width;
      menu.style.width = width + "px";
      var left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      menu.style.left = left + "px";
      menu.style.top = (r.bottom + 6) + "px";
      var h = menu.offsetHeight;
      if (r.bottom + 6 + h > window.innerHeight - 8 && r.top - 6 - h > 8) {
        menu.style.top = (r.top - 6 - h) + "px";
      }
    }

    function open() {
      closeAllMenus();
      buildMenu();
      menu.style.top = "-9999px";
      menu.style.left = "-9999px";
      menu.classList.add("is-open");
      position();
      btn.setAttribute("aria-expanded", "true");
      activeIndex = select.selectedIndex;
    }

    function close() {
      menu.classList.remove("is-open");
      btn.setAttribute("aria-expanded", "false");
    }

    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (menu.classList.contains("is-open")) close(); else open();
    });

    btn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!menu.classList.contains("is-open")) open();
        var items = menu.children;
        if (!items.length) return;
        activeIndex = e.key === "ArrowDown" ? Math.min(items.length - 1, activeIndex + 1) : Math.max(0, activeIndex - 1);
        Array.prototype.forEach.call(items, function (it, i) { it.classList.toggle("is-active", i === activeIndex); });
        if (items[activeIndex]) items[activeIndex].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" || e.key === " ") {
        if (menu.classList.contains("is-open")) { e.preventDefault(); if (menu.children[activeIndex]) menu.children[activeIndex].click(); }
      } else if (e.key === "Escape") { close(); }
    });

    select.addEventListener("change", syncLabel);
    document.addEventListener("click", function (e) {
      if (!wrap.contains(e.target) && !menu.contains(e.target)) close();
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);

    syncLabel();
  }

  function cleanup(node) {
    if (node.nodeType !== 1) return;
    var selects = [];
    if (node.matches && node.matches("select")) selects.push(node);
    if (node.querySelectorAll) Array.prototype.forEach.call(node.querySelectorAll("select"), function (s) { selects.push(s); });
    selects.forEach(function (s) {
      if (s.__csMenu && !s.isConnected) {
        if (s.__csMenu.parentNode) s.__csMenu.parentNode.removeChild(s.__csMenu);
        s.__csMenu = null;
      }
    });
  }

  function enhanceAll(root) {
    var scope = root && root.querySelectorAll ? root : document;
    if (scope.querySelectorAll) Array.prototype.forEach.call(scope.querySelectorAll("select"), enhance);
    if (scope.matches && scope.matches("select")) enhance(scope);
  }

  function start() {
    injectCss();
    enhanceAll(document);
    if (window.MutationObserver) {
      var mo = new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          m.addedNodes.forEach(function (n) { if (n.nodeType === 1) enhanceAll(n); });
          m.removedNodes.forEach(function (n) { if (n.nodeType === 1) cleanup(n); });
        });
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
  }

  window.enhanceSelects = enhanceAll;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
