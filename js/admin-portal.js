(function () {
  "use strict";
  const PER_PAGE = 7;
  const LS_NAME = "meowk_admin_name";
  const LS_AVATAR = "meowk_admin_avatar";
  const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
  const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
  const AVATAR_DATA_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

  const list = document.querySelector("[data-orders]");
  const template = document.querySelector("#adminOrderTemplate");
  const pagerEl = document.querySelector("[data-pager]");
  const countEl = document.querySelector("[data-count]");
  const searchEl = document.querySelector("[data-search]");
  const fromEl = document.querySelector("[data-from]");
  const toEl = document.querySelector("[data-to]");
  const sourceEl = document.querySelector("[data-source]");
  const msgEl = document.querySelector("[data-msg]");
  const newBox = document.querySelector("[data-neworder]");
  const inviteBox = document.querySelector("[data-invite]");
  const setMsgEl = document.querySelector("[data-set-msg]");
  const reportsList = document.querySelector("[data-reports-list]");
  const reportsMsg = document.querySelector("[data-reports-msg]");
  const reviewsList = document.querySelector("[data-reviews-list]");
  const reviewsMsg = document.querySelector("[data-reviews-msg]");
  const sessionsList = document.querySelector("[data-sessions-list]");
  const sessionsMsg = document.querySelector("[data-sessions-msg]");
  let reviewStatus = "pending";
  const statsEl = document.querySelector("[data-stats]");
  const analyticsMsg = document.querySelector("[data-analytics-msg]");
  const usersList = document.querySelector("[data-users-list]");
  const usersMsg = document.querySelector("[data-users-msg]");
  const deletionsWrap = document.querySelector("[data-deletions-wrap]");
  const deletionsList = document.querySelector("[data-deletion-requests]");
  const customersList = document.querySelector("[data-customers-list]");
  const customersMsg = document.querySelector("[data-customers-msg]");
  const sharingMsg = document.querySelector("[data-sharing-msg]");
  const uploadMsg = document.querySelector("[data-upload-msg]");
  const trashList = document.querySelector("[data-trash-list]");
  const trashMsg = document.querySelector("[data-trash-msg]");
  const trashKind = document.querySelector("[data-trash-kind]");
  const trashHead = document.querySelector("[data-trash-head]");
  const requestsList = document.querySelector("[data-requests-list]");
  const requestsMsg = document.querySelector("[data-requests-msg]");

  let orders = [];
  let page = 1;
  let tab = "dispatch";
  let inviteUrl = "";
  let profileName = localStorage.getItem(LS_NAME) || "";
  let profileAvatar = (function () {
    const stored = localStorage.getItem(LS_AVATAR) || "";
    return AVATAR_DATA_RE.test(stored) ? stored : "";
  })();

  const palette = ["#6ea8ff", "#ffcf5c", "#d8a0ff", "#35d07f", "#ff6b8b", "#38d0d0", "#f0a35c"];
  const stageLabels = { brief: "Бриф", design: "Дизайн", development: "Разработка", review: "Проверка", launch: "Запуск", support: "Поддержка", done: "Готово", paused: "Пауза", cancelled: "Отмена" };
  const inviteLinks = {};

  function csrf() {
    const entry = document.cookie.split(";").map(function (p) { return p.trim(); }).find(function (p) { return p.startsWith("__Host-meowk_admin_csrf="); });
    return entry ? decodeURIComponent(entry.slice(entry.indexOf("=") + 1)) : "";
  }

  async function api(path, options) {
    const settings = Object.assign({ credentials: "same-origin", cache: "no-store" }, options || {});
    settings.headers = Object.assign({ Accept: "application/json" }, settings.headers || {});
    if (settings.method && settings.method !== "GET") {
      settings.headers["Content-Type"] = "application/json";
      settings.headers["X-CSRF-Token"] = csrf();
    }
    const response = await fetch(path, settings);
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(response.status === 403 ? "Access denied or session expired." : "Request failed. Check Worker and database.");
    return data;
  }

  function say(text, isError) {
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.hidden = !text;
    msgEl.classList.toggle("is-error", Boolean(isError));
  }

  function setSaved(text, isError) {
    if (!setMsgEl) return;
    setMsgEl.textContent = text;
    setMsgEl.hidden = !text;
    setMsgEl.classList.toggle("is-error", Boolean(isError));
  }

  function fmtTs(value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    const p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }

  function initial(name) { return (name || "?").trim().charAt(0).toUpperCase(); }
  function colorFor(name) {
    let sum = 0;
    for (let i = 0; i < (name || "").length; i += 1) sum += name.charCodeAt(i);
    return palette[sum % palette.length];
  }

  function filtered() {
    const from = fromEl && fromEl.value ? fromEl.value : "";
    const to = toEl && toEl.value ? toEl.value : "";
    const source = sourceEl && sourceEl.value ? sourceEl.value : "";
    const q = searchEl ? searchEl.value.trim().toLowerCase() : "";
    return orders.filter(function (o) {
      const day = String(o.updated_at || "").slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (source && o.service_type !== source) return false;
      if (tab === "activity" && (o.status === "done" || o.status === "cancelled")) return false;
      if (q) {
        const hay = [o.client_name, o.title, o.service_type].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderRow(order) {
    const fragment = template.content.cloneNode(true);
    const row = fragment.querySelector("[data-row]");
    const dot = fragment.querySelector("[data-dot]");
    dot.style.background = colorFor(order.client_name);
    dot.textContent = initial(order.client_name);
    fragment.querySelector("[data-client]").textContent = order.client_name || "Client";
    fragment.querySelector("[data-source-cell]").textContent = order.service_type || "—";
    fragment.querySelector("[data-ts]").textContent = fmtTs(order.updated_at);
    fragment.querySelector("[data-flag]").textContent = "0";
    fragment.querySelector("[data-summary]").textContent = order.summary || "No description.";

    const stage = order.status === "paused" || order.status === "cancelled"
      ? (order.active_stage || "brief")
      : (order.status || "brief");
    const activeStage = order.status === "paused" || order.status === "cancelled" ? order.status : stage;

    Array.prototype.slice.call(fragment.querySelectorAll("[data-stage]")).forEach(function (chip) {
      chip.classList.toggle("is-active", chip.getAttribute("data-stage") === activeStage);
      chip.addEventListener("click", async function () {
        const next = chip.getAttribute("data-stage");
        if (next === activeStage) return;
        if (next === "cancelled" && !(await window.meowkConfirm("Отменить заказ «" + (order.title || order.client_name || "") + "»?", { okText: "Отменить" }))) return;
        const label = stageLabels[next] || next;
        chip.disabled = true;
        try {
          await api("/api/admin/orders/" + order.id + "/stage", {
            method: "POST",
            body: JSON.stringify({ status: next, title: "Этап: " + label, note: "", client_visible: true })
          });
          say("Этап обновлён: " + label);
          await loadOrders();
          loadBadges();
        } catch (error) { say(error.message, true); chip.disabled = false; }
      });
    });

    fragment.querySelector("[data-row-toggle]").addEventListener("click", function () { row.classList.toggle("is-open"); });

    fragment.querySelector("[data-stage-form]").addEventListener("submit", async function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      const values = Object.fromEntries(new FormData(form));
      values.client_visible = form.elements.client_visible.checked;
      values.status = order.status === "paused" || order.status === "cancelled" ? order.status : stage;
      try { await api("/api/admin/orders/" + order.id + "/stage", { method: "POST", body: JSON.stringify(values) }); await loadOrders(); say("Обновление отправлено клиенту."); }
      catch (error) { say(error.message, true); }
    });

    async function ensureLink() {
      if (inviteLinks[order.id]) return inviteLinks[order.id];
      const result = await api("/api/admin/orders/" + order.id + "/invite", { method: "POST", body: "{}" });
      inviteLinks[order.id] = result.invite_url;
      return result.invite_url;
    }

    fragment.querySelector("[data-reissue]").addEventListener("click", async function () {
      try { const result = await api("/api/admin/orders/" + order.id + "/invite", { method: "POST", body: "{}" }); inviteLinks[order.id] = result.invite_url; showInvite(result.invite_url); say("Новая ссылка для клиента готова."); }
      catch (error) { say(error.message, true); }
    });

    const copyLink = fragment.querySelector("[data-copy-link]");
    if (copyLink) copyLink.addEventListener("click", async function () {
      try {
        const url = await ensureLink();
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(url);
        say("Ссылка для клиента скопирована.");
      } catch (error) { say("Не удалось получить ссылку.", true); }
    });

    const tg = fragment.querySelector("[data-share-tg]");
    if (tg) tg.addEventListener("click", async function (event) {
      event.preventDefault();
      try {
        const url = await ensureLink();
        window.open("https://t.me/share/url?url=" + encodeURIComponent(url), "_blank", "noopener");
      } catch (error) { say("Не удалось получить ссылку.", true); }
    });

    fragment.querySelector("[data-order-delete]").addEventListener("click", async function () {
      if (!(await window.meowkConfirm("Удалить заказ «" + (order.title || order.client_name || "") + "»? Это необратимо.", { okText: "Удалить" }))) return;
      try {
        await api("/api/admin/orders/" + order.id, { method: "DELETE", body: "{}" });
        say("Заказ удалён.");
        await loadOrders();
        loadBadges();
      } catch (error) { say(error.message, true); }
    });

    return fragment;
  }

  function renderPager(total) {
    if (!pagerEl) return;
    const pages = Math.max(1, Math.ceil(total / PER_PAGE));
    if (page > pages) page = pages;
    pagerEl.replaceChildren();
    if (pages <= 1) return;
    const prev = document.createElement("button");
    prev.type = "button"; prev.className = "prev"; prev.textContent = "Previous";
    prev.disabled = page <= 1;
    prev.addEventListener("click", function () { if (page > 1) { page -= 1; render(); } });
    pagerEl.appendChild(prev);
    for (let i = 1; i <= pages; i += 1) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = String(i);
      if (i === page) b.classList.add("is-active");
      b.addEventListener("click", function () { page = i; render(); });
      pagerEl.appendChild(b);
    }
    const next = document.createElement("button");
    next.type = "button"; next.className = "prev"; next.textContent = "Next";
    next.disabled = page >= pages;
    next.addEventListener("click", function () { if (page < pages) { page += 1; render(); } });
    pagerEl.appendChild(next);
  }

  function render() {
    if (!list) return;
    const rows = filtered();
    if (countEl) countEl.textContent = String(rows.length);
    const start = (page - 1) * PER_PAGE;
    list.replaceChildren();
    const slice = rows.slice(start, start + PER_PAGE);
    if (!slice.length) {
      const empty = document.createElement("p");
      empty.style.cssText = "padding:18px;color:var(--mut)";
      empty.textContent = orders.length ? "No rows match the filter." : "No records yet.";
      list.appendChild(empty);
    } else {
      slice.forEach(function (o) { list.appendChild(renderRow(o)); });
    }
    renderPager(rows.length);
  }

  function openNewBox() {
    if (!newBox) return;
    newBox.hidden = false;
    requestAnimationFrame(function () { newBox.classList.add("is-open"); });
  }
  function closeNewBox() {
    if (!newBox) return;
    newBox.classList.remove("is-open");
    setTimeout(function () { if (!newBox.classList.contains("is-open")) newBox.hidden = true; }, 320);
  }

  function showInvite(url) {
    inviteUrl = url || "";
    const anchor = inviteBox && inviteBox.querySelector("[data-invite-link]");
    if (anchor) { anchor.href = inviteUrl; anchor.textContent = inviteUrl; }
    if (inviteBox) inviteBox.hidden = !inviteUrl;
    openNewBox();
    if (inviteUrl) say("Order created. One-time client link is ready.");
  }

  async function loadOrders() {
    if (!list) return;
    try {
      const data = await api("/api/admin/orders");
      orders = data.orders || [];
      if (sourceEl) {
        const current = sourceEl.value;
        const types = Array.from(new Set(orders.map(function (o) { return o.service_type; }).filter(Boolean)));
        sourceEl.replaceChildren(new Option("All sources", ""));
        types.forEach(function (t) { sourceEl.appendChild(new Option(t, t)); });
        sourceEl.value = current;
      }
      render();
    } catch (error) {
      list.replaceChildren(Object.assign(document.createElement("p"), { textContent: error.message, style: "padding:18px;color:var(--mut)" }));
    }
  }

  // ---- view switching ----
  function showPane(name) {
    document.querySelectorAll("[data-pane]").forEach(function (s) { s.hidden = s.getAttribute("data-pane") !== name; });
  }
  function setSideActive(view) {
    document.querySelectorAll(".ap-item").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-view") === view); });
  }
  function setTopActive(top) {
    document.querySelectorAll(".ap-nav button").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-top") === top); });
  }
  function openPlaceholder(title) {
    const el = document.querySelector("[data-ph-title]");
    if (el) el.textContent = title || "Section";
    showPane("placeholder");
  }

  document.querySelectorAll(".ap-item").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const view = btn.getAttribute("data-view");
      setSideActive(view);
      if (view === "panel") { setTopActive("dashboards"); showPane("panel"); loadRequests(); }
      else if (view === "profile" || view === "account") { setTopActive("settings"); showPane("settings"); applyProfile(); }
      else if (view === "reports") { setTopActive("reports"); showPane("reports"); loadReports(); }
      else if (view === "reviews") { setTopActive(""); showPane("reviews"); loadReviews(); }
      else if (view === "sessions") { setTopActive(""); showPane("sessions"); loadSessions(); }
      else if (view === "users") { setTopActive(""); showPane("users"); loadUsers(); }
      else if (view === "customers") { setTopActive(""); showPane("customers"); loadCustomers(); }
      else if (view === "sharing") { setTopActive(""); showPane("sharing"); }
      else if (view === "upload") { setTopActive(""); showPane("upload"); }
      else if (view === "delete") { setTopActive(""); showPane("delete"); loadTrash(); }
      else if (view === "videos") { setTopActive(""); showPane("videos"); }
      else { setTopActive(""); openPlaceholder(btn.getAttribute("data-title")); }
      loadBadges();
    });
  });

  document.querySelectorAll(".ap-nav button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const top = btn.getAttribute("data-top");
      setTopActive(top);
      if (top === "dashboards") { setSideActive("panel"); showPane("panel"); loadRequests(); }
      else if (top === "settings") { setSideActive(""); showPane("settings"); applyProfile(); }
      else if (top === "reports") { setSideActive("reports"); showPane("reports"); loadReports(); }
      else if (top === "analytics") { setSideActive(""); showPane("analytics"); loadAnalytics(); }
      else { setSideActive(""); openPlaceholder(top.charAt(0).toUpperCase() + top.slice(1)); }
    });
  });

  document.querySelectorAll("[data-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      tab = btn.getAttribute("data-tab");
      document.querySelectorAll("[data-tab]").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
      page = 1; render();
    });
  });

  const applyBtn = document.querySelector("[data-filter]");
  if (applyBtn) applyBtn.addEventListener("click", function () { page = 1; render(); });
  if (searchEl) searchEl.addEventListener("input", function () { page = 1; render(); });

  const csvBtn = document.querySelector("[data-csv]");
  if (csvBtn) csvBtn.addEventListener("click", function () {
    const rows = filtered();
    const head = ["User", "Source", "Time Stamp", "Error Flag"];
    const esc = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
    const lines = [head.map(esc).join(",")].concat(rows.map(function (o) {
      return [o.client_name, o.service_type, fmtTs(o.updated_at), "0"].map(esc).join(",");
    }));
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "meowk-records.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  const toggleNew = document.querySelector("[data-toggle-new]");
  if (toggleNew && newBox) toggleNew.addEventListener("click", function () {
    if (newBox.hidden || !newBox.classList.contains("is-open")) openNewBox(); else closeNewBox();
  });

  const createForm = document.querySelector("[data-create]");
  if (createForm) createForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const submit = createForm.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(createForm));
      const result = await api("/api/admin/orders", { method: "POST", body: JSON.stringify(data) });
      showInvite(result.invite_url);
      createForm.reset();
      await loadOrders();
    } catch (error) { say(error.message, true); }
    finally { submit.disabled = false; }
  });

  const copy = document.querySelector("[data-copy]");
  if (copy) copy.addEventListener("click", async function () {
    try { await navigator.clipboard.writeText(inviteUrl); say("Link copied."); }
    catch { say("Copy failed. Select the link manually.", true); }
  });

  // ---- profile (name + avatar) ----
  function applyProfile() {
    const name = profileName || "Admin";
    document.querySelectorAll("[data-admin-name]").forEach(function (el) { el.textContent = name; });
    const letter = initial(name);
    document.querySelectorAll("[data-admin-avatar]").forEach(function (el) {
      if (profileAvatar && AVATAR_DATA_RE.test(profileAvatar)) { el.style.backgroundImage = "url(\"" + profileAvatar + "\")"; el.textContent = ""; }
      else { el.style.backgroundImage = "none"; el.textContent = letter; }
    });
    const prev = document.querySelector("[data-avatar-preview]");
    if (prev) {
      if (profileAvatar && AVATAR_DATA_RE.test(profileAvatar)) { prev.style.backgroundImage = "url(\"" + profileAvatar + "\")"; prev.textContent = ""; }
      else { prev.style.backgroundImage = "none"; prev.textContent = letter; }
    }
    const input = document.querySelector("[data-name-input]");
    if (input) input.value = profileName;
  }

  const avatarFile = document.querySelector("[data-avatar-file]");
  const avatarPick = document.querySelector("[data-avatar-pick]");
  if (avatarPick && avatarFile) avatarPick.addEventListener("click", function () { avatarFile.click(); });
  if (avatarFile) avatarFile.addEventListener("change", function () {
    const file = avatarFile.files && avatarFile.files[0];
    if (!file) return;
    if (!AVATAR_TYPES.has(file.type)) {
      avatarFile.value = "";
      setSaved("Only JPG, PNG or WebP images are allowed.", true);
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      avatarFile.value = "";
      setSaved("Image is too large. Maximum size is 2 MB.", true);
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext("2d");
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const nextAvatar = canvas.toDataURL("image/jpeg", 0.85);
        if (!AVATAR_DATA_RE.test(nextAvatar)) {
          setSaved("Could not process the image.", true);
          return;
        }
        profileAvatar = nextAvatar;
        applyProfile();
        setSaved("Avatar ready — press Save changes.");
      };
      img.onerror = function () {
        profileAvatar = "";
        avatarFile.value = "";
        setSaved("Could not read the image.", true);
      };
      img.src = String(reader.result);
    };
    reader.onerror = function () {
      avatarFile.value = "";
      setSaved("Could not read the file.", true);
    };
    reader.readAsDataURL(file);
  });

  const saveProfile = document.querySelector("[data-save-profile]");
  if (saveProfile) saveProfile.addEventListener("click", function () {
    const input = document.querySelector("[data-name-input]");
    profileName = (input ? input.value : "").trim().slice(0, 40);
    try {
      localStorage.setItem(LS_NAME, profileName);
      if (profileAvatar) localStorage.setItem(LS_AVATAR, profileAvatar); else localStorage.removeItem(LS_AVATAR);
      applyProfile();
      setSaved("Saved.");
    } catch (e) { setSaved("Could not save (storage full).", true); }
  });

  // ---- user menu / logout ----
  const userMenu = document.querySelector("[data-user-menu]");
  const menu = document.querySelector("[data-menu]");
  if (userMenu && menu) {
    userMenu.addEventListener("click", function (event) {
      if (event.target.closest("[data-logout]")) return;
      menu.hidden = !menu.hidden;
    });
    document.addEventListener("click", function (event) {
      if (!userMenu.contains(event.target)) menu.hidden = true;
    });
  }
  const logoutBtn = document.querySelector("[data-logout]");
  if (logoutBtn) logoutBtn.addEventListener("click", async function () {
    logoutBtn.disabled = true;
    try { await api("/api/auth/logout", { method: "POST", body: "{}" }); }
    finally { window.location.replace("/profile"); }
  });

  function msgTo(el, text, isError) {
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
    el.classList.toggle("is-error", Boolean(isError));
  }
  function badgeClass(status) {
    return ({ new: "warn", reviewing: "", resolved: "ok", rejected: "bad", pending: "warn", approved: "ok", deleted: "bad" })[status] || "";
  }
  function placeholder(text) {
    return Object.assign(document.createElement("p"), { textContent: text, style: "padding:18px;color:var(--mut)" });
  }

  async function loadReports() {
    if (!reportsList) return;
    reportsList.replaceChildren(placeholder("Loading…"));
    try {
      const data = await api("/api/admin/reports");
      const rows = data.reports || [];
      reportsList.replaceChildren();
      if (!rows.length) { reportsList.appendChild(placeholder("No reports.")); return; }
      rows.forEach(function (r) {
        const row = document.createElement("div");
        row.className = "ap-list-row";
        row.style.gridTemplateColumns = "1.1fr 1.6fr .6fr 1.4fr";
        const from = document.createElement("span"); from.className = "cell";
        from.textContent = (r.name || "—") + (r.contact ? " · " + r.contact : "");
        const text = document.createElement("span"); text.className = "cell"; text.textContent = r.message;
        const st = document.createElement("span"); st.className = "cell";
        const b = document.createElement("span"); b.className = "ap-badge2 " + badgeClass(r.status); b.textContent = r.status; st.appendChild(b);
        const act = document.createElement("span"); act.className = "cell ap-row-actions";
        [["reviewing", "В работу", ""], ["resolved", "Решить", "ok"], ["rejected", "Отклонить", "bad"]].forEach(function (p) {
          const btn = document.createElement("button"); btn.type = "button"; btn.className = "ap-mini " + p[2]; btn.textContent = p[1];
          btn.addEventListener("click", async function () {
            btn.disabled = true;
            try { await api("/api/admin/reports/" + r.id + "/status", { method: "POST", body: JSON.stringify({ status: p[0] }) }); msgTo(reportsMsg, "Report updated."); await loadReports(); }
            catch (e) { msgTo(reportsMsg, e.message, true); btn.disabled = false; }
          });
          act.appendChild(btn);
        });
        const delBtn = document.createElement("button"); delBtn.type = "button"; delBtn.className = "ap-mini bad"; delBtn.textContent = "Удалить";
        delBtn.addEventListener("click", async function () {
          if (!(await window.meowkConfirm("Переместить жалобу в историю удалённого?", { okText: "Удалить" }))) return;
          delBtn.disabled = true;
          try { await api("/api/admin/reports/" + r.id + "/delete", { method: "POST", body: "{}" }); msgTo(reportsMsg, "Жалоба в истории удалённого."); await loadReports(); loadBadges(); }
          catch (e) { msgTo(reportsMsg, e.message, true); delBtn.disabled = false; }
        });
        act.appendChild(delBtn);
        row.append(from, text, st, act);
        reportsList.appendChild(row);
      });
    } catch (e) { msgTo(reportsMsg, e.message, true); }
  }

  async function loadReviews() {
    if (!reviewsList) return;
    reviewsList.replaceChildren(placeholder("Loading…"));
    try {
      const data = await api("/api/admin/reviews?status=" + encodeURIComponent(reviewStatus));
      const rows = data.reviews || [];
      reviewsList.replaceChildren();
      if (!rows.length) { reviewsList.appendChild(placeholder("No reviews.")); return; }
      const actionsFor = {
        pending: [["approve", "Одобрить", "ok"], ["reject", "Отклонить", "bad"]],
        approved: [["delete", "Удалить", "bad"]],
        rejected: [["approve", "Одобрить", "ok"], ["delete", "Удалить", "bad"]],
        deleted: [["restore", "Восстановить", "ok"]]
      }[reviewStatus] || [];
      rows.forEach(function (r) {
        const row = document.createElement("div");
        row.className = "ap-list-row";
        row.style.gridTemplateColumns = ".9fr 2fr .5fr 1.1fr";
        const author = document.createElement("span"); author.className = "cell"; author.textContent = r.author;
        const text = document.createElement("span"); text.className = "cell"; text.textContent = r.text;
        const rate = document.createElement("span"); rate.className = "cell"; rate.textContent = "★".repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)));
        const act = document.createElement("span"); act.className = "cell ap-row-actions";
        actionsFor.forEach(function (p) {
          const btn = document.createElement("button"); btn.type = "button"; btn.className = "ap-mini " + p[2]; btn.textContent = p[1];
          btn.addEventListener("click", async function () {
            btn.disabled = true;
            try { await api("/api/admin/reviews/" + r.id + "/" + p[0], { method: "POST", body: "{}" }); msgTo(reviewsMsg, "Review updated."); await loadReviews(); }
            catch (e) { msgTo(reviewsMsg, e.message, true); btn.disabled = false; }
          });
          act.appendChild(btn);
        });
        row.append(author, text, rate, act);
        reviewsList.appendChild(row);
      });
    } catch (e) { msgTo(reviewsMsg, e.message, true); }
  }

  async function loadSessions() {
    if (!sessionsList) return;
    sessionsList.replaceChildren(placeholder("Loading…"));
    try {
      const data = await api("/api/admin/sessions");
      const rows = data.sessions || [];
      sessionsList.replaceChildren();
      if (!rows.length) { sessionsList.appendChild(placeholder("No active sessions.")); return; }
      rows.forEach(function (s) {
        const row = document.createElement("div");
        row.className = "ap-list-row";
        row.style.gridTemplateColumns = "1.6fr 1.2fr 1.2fr .7fr";
        const email = document.createElement("span"); email.className = "cell";
        const strong = document.createElement("b"); strong.textContent = s.email; email.appendChild(strong);
        if (s.current) { const c = document.createElement("span"); c.className = "ap-badge2 ok"; c.textContent = "you"; c.style.marginLeft = "8px"; email.appendChild(c); }
        const created = document.createElement("span"); created.className = "cell muted"; created.textContent = fmtTs(s.created_at);
        const expires = document.createElement("span"); expires.className = "cell muted"; expires.textContent = fmtTs(s.expires_at);
        const act = document.createElement("span"); act.className = "cell ap-row-actions";
        const btn = document.createElement("button"); btn.type = "button"; btn.className = "ap-mini bad"; btn.textContent = "Revoke";
        if (s.current) { btn.disabled = true; btn.style.opacity = ".5"; btn.title = "Current session"; }
        btn.addEventListener("click", async function () {
          btn.disabled = true;
          try { await api("/api/admin/sessions/" + s.id + "/revoke", { method: "POST", body: "{}" }); msgTo(sessionsMsg, "Session revoked."); await loadSessions(); }
          catch (e) { msgTo(sessionsMsg, e.message, true); btn.disabled = false; }
        });
        act.appendChild(btn);
        row.append(email, created, expires, act);
        sessionsList.appendChild(row);
      });
    } catch (e) { msgTo(sessionsMsg, e.message, true); }
  }

  document.querySelectorAll("[data-rview]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      reviewStatus = btn.getAttribute("data-rview");
      document.querySelectorAll("[data-rview]").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
      loadReviews();
    });
  });
  const rRefresh = document.querySelector("[data-reports-refresh]");
  if (rRefresh) rRefresh.addEventListener("click", loadReports);
  const rvRefresh = document.querySelector("[data-reviews-refresh]");
  if (rvRefresh) rvRefresh.addEventListener("click", loadReviews);
  const sRefresh = document.querySelector("[data-sessions-refresh]");
  if (sRefresh) sRefresh.addEventListener("click", loadSessions);

  async function loadAnalytics() {
    if (!statsEl) return;
    try {
      const data = await api("/api/admin/stats");
      const s = data.stats || {};
      statsEl.replaceChildren();
      [["Users", s.users], ["Customers", s.clients], ["Orders", s.orders], ["Pending reviews", s.reviews_pending], ["Approved reviews", s.reviews_approved], ["New reports", s.reports_new]].forEach(function (p) {
        const card = document.createElement("div"); card.className = "stat-card";
        const b = document.createElement("b"); b.textContent = String(p[1] == null ? 0 : p[1]);
        const sp = document.createElement("span"); sp.textContent = p[0];
        card.append(b, sp); statsEl.appendChild(card);
      });
    } catch (e) { msgTo(analyticsMsg, e.message, true); }
  }

  async function loadUsers() {
    if (!usersList) return;
    usersList.replaceChildren(placeholder("Loading…"));
    try {
      const data = await api("/api/admin/users");
      const rows = data.users || [];
      let requests = [];
      try { requests = (await api("/api/admin/deletion-requests")).requests || []; } catch (e) { requests = []; }

      if (deletionsWrap && deletionsList) {
        deletionsWrap.hidden = !requests.length;
        deletionsList.replaceChildren();
        requests.forEach(function (r) {
          const row = document.createElement("div"); row.className = "ap-list-row"; row.style.gridTemplateColumns = "1.6fr 1fr";
          const email = document.createElement("span"); email.className = "cell"; email.textContent = r.email;
          const del = document.createElement("button"); del.className = "ap-btn"; del.type = "button"; del.textContent = "Удалить";
          del.addEventListener("click", async function () {
            if (!(await window.meowkConfirm("Удалить пользователя " + r.email + "?", { okText: "Удалить" }))) return;
            del.disabled = true;
            try { await api("/api/admin/users/" + r.user_id, { method: "DELETE", body: "{}" }); msgTo(usersMsg, "User deleted."); await loadUsers(); }
            catch (e) { msgTo(usersMsg, e.message, true); del.disabled = false; }
          });
          row.append(email, del); deletionsList.appendChild(row);
        });
      }

      usersList.replaceChildren();
      if (!rows.length) { usersList.appendChild(placeholder("No users.")); return; }
      rows.forEach(function (u) {
        const row = document.createElement("div"); row.className = "ap-list-row"; row.style.gridTemplateColumns = "1.6fr 1.2fr 1fr auto";
        const email = document.createElement("span"); email.className = "cell"; email.textContent = u.email;
        const name = document.createElement("span"); name.className = "cell"; name.textContent = u.name || "—";
        const created = document.createElement("span"); created.className = "cell muted"; created.textContent = fmtTs(u.created_at);
        const del = document.createElement("button"); del.className = "ap-btn"; del.type = "button"; del.textContent = "Удалить";
        del.addEventListener("click", async function () {
          if (!(await window.meowkConfirm("Удалить пользователя " + u.email + "?", { okText: "Удалить" }))) return;
          del.disabled = true;
          try { await api("/api/admin/users/" + u.id, { method: "DELETE", body: "{}" }); msgTo(usersMsg, "User deleted."); await loadUsers(); }
          catch (e) { msgTo(usersMsg, e.message, true); del.disabled = false; }
        });
        row.append(email, name, created, del); usersList.appendChild(row);
      });
    } catch (e) { msgTo(usersMsg, e.message, true); }
  }

  async function loadCustomers() {
    if (!customersList) return;
    customersList.replaceChildren(placeholder("Loading…"));
    try {
      const data = await api("/api/admin/clients");
      const rows = data.clients || [];
      customersList.replaceChildren();
      if (!rows.length) { customersList.appendChild(placeholder("No customers.")); return; }
      rows.forEach(function (c) {
        const row = document.createElement("div"); row.className = "ap-list-row"; row.style.gridTemplateColumns = "1.6fr .6fr 1fr";
        const name = document.createElement("span"); name.className = "cell"; name.textContent = c.name;
        const count = document.createElement("span"); count.className = "cell"; count.textContent = String(c.orders_count || 0);
        const created = document.createElement("span"); created.className = "cell muted"; created.textContent = fmtTs(c.created_at);
        row.append(name, count, created); customersList.appendChild(row);
      });
    } catch (e) { msgTo(customersMsg, e.message, true); }
  }

  const TRASH_COLUMNS = {
    reviews: {
      head: ["Тип", "Автор", "Текст", "Оценка", ""],
      cols: "0.7fr 1.2fr 2fr .6fr .9fr",
      cells: function (r) { return ["Отзыв", r.author || "—", r.text || "—", "★".repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)))]; }
    },
    reports: {
      head: ["Тип", "Имя", "Текст", "Контакт", ""],
      cols: "0.7fr 1fr 2fr 1fr .9fr",
      cells: function (r) { return ["Жалоба", r.name || "—", r.message || "—", r.contact || "—"]; }
    },
    orders: {
      head: ["Тип", "Имя", "Контакт", "Тип сайта", "Бюджет", "Запуск", "Текст", ""],
      cols: "0.6fr 1fr 1fr .9fr .7fr .8fr 1.6fr .9fr",
      cells: function (r) { return ["Заказ", r.name || "—", r.contact || "—", r.site_type || "—", r.budget || "—", r.deadline || "—", r.message || "—"]; }
    }
  };

  async function loadTrash() {
    if (!trashList) return;
    const kind = trashKind && trashKind.value ? trashKind.value : "reviews";
    const conf = TRASH_COLUMNS[kind] || TRASH_COLUMNS.reviews;
    if (trashHead) {
      trashHead.style.gridTemplateColumns = conf.cols;
      trashHead.replaceChildren();
      conf.head.forEach(function (label) {
        const s = document.createElement("span"); s.textContent = label; trashHead.appendChild(s);
      });
    }
    trashList.replaceChildren(placeholder("Загрузка…"));
    try {
      const data = await api("/api/admin/trash?kind=" + encodeURIComponent(kind));
      const rows = data.items || [];
      trashList.replaceChildren();
      if (!rows.length) { trashList.appendChild(placeholder("Здесь пусто.")); return; }
      rows.forEach(function (r) {
        const row = document.createElement("div"); row.className = "ap-list-row"; row.style.gridTemplateColumns = conf.cols;
        conf.cells(r).forEach(function (value) {
          const cell = document.createElement("span"); cell.className = "cell"; cell.textContent = value; row.appendChild(cell);
        });
        const del = document.createElement("button"); del.type = "button"; del.className = "ap-btn"; del.textContent = "Удалить";
        del.addEventListener("click", async function () {
          if (!(await window.meowkConfirm("Удалить навсегда? Восстановить будет нельзя.", { okText: "Удалить" }))) return;
          del.disabled = true;
          try { await api("/api/admin/trash/" + kind + "/" + r.id, { method: "DELETE", body: "{}" }); msgTo(trashMsg, "Удалено навсегда."); await loadTrash(); }
          catch (e) { msgTo(trashMsg, e.message, true); del.disabled = false; }
        });
        row.appendChild(del);
        trashList.appendChild(row);
      });
    } catch (e) { msgTo(trashMsg, e.message, true); }
  }

  function csvDownload(name, head, rows) {
    const esc = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
    const lines = [head.map(esc).join(",")].concat(rows.map(function (r) { return r.map(esc).join(","); }));
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    URL.revokeObjectURL(a.href);
  }

  async function exportData(kind) {
    try {
      if (kind === "orders") { const d = await api("/api/admin/orders"); csvDownload("meowk-orders.csv", ["User", "Source", "Stage", "Date"], (d.orders || []).map(function (o) { return [o.client_name, o.service_type, o.stage_label, fmtTs(o.updated_at)]; })); }
      else if (kind === "users") { const d = await api("/api/admin/users"); csvDownload("meowk-users.csv", ["Email", "Name", "Created"], (d.users || []).map(function (u) { return [u.email, u.name, fmtTs(u.created_at)]; })); }
      else if (kind === "clients") { const d = await api("/api/admin/clients"); csvDownload("meowk-customers.csv", ["Customer", "Orders", "Created"], (d.clients || []).map(function (c) { return [c.name, c.orders_count, fmtTs(c.created_at)]; })); }
      else if (kind === "reviews") { const d = await api("/api/admin/reviews?status=all"); csvDownload("meowk-reviews.csv", ["Author", "Rating", "Text", "Status", "Created"], (d.reviews || []).map(function (r) { return [r.author, r.rating, r.text, r.status, fmtTs(r.created_at)]; })); }
      else if (kind === "reports") { const d = await api("/api/admin/reports"); csvDownload("meowk-reports.csv", ["From", "Contact", "Message", "Status", "Created"], (d.reports || []).map(function (r) { return [r.name, r.contact, r.message, r.status, fmtTs(r.created_at)]; })); }
      msgTo(sharingMsg, "Downloaded.");
    } catch (e) { msgTo(sharingMsg, e.message, true); }
  }

  document.querySelectorAll("[data-export]").forEach(function (btn) {
    btn.addEventListener("click", function () { exportData(btn.getAttribute("data-export")); });
  });
  const aRefresh = document.querySelector("[data-analytics-refresh]");
  if (aRefresh) aRefresh.addEventListener("click", loadAnalytics);
  const uRefresh = document.querySelector("[data-users-refresh]");
  if (uRefresh) uRefresh.addEventListener("click", loadUsers);
  const cRefresh = document.querySelector("[data-customers-refresh]");
  if (cRefresh) cRefresh.addEventListener("click", loadCustomers);
  const tRefresh = document.querySelector("[data-trash-refresh]");
  if (tRefresh) tRefresh.addEventListener("click", loadTrash);
  if (trashKind) trashKind.addEventListener("change", loadTrash);

  const arForm = document.querySelector("[data-admin-review-create]");
  if (arForm) arForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const btn = arForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(arForm));
      await api("/api/admin/reviews", { method: "POST", body: JSON.stringify({ author: data.author, rating: Number(data.rating) || 5, text: data.text }) });
      arForm.reset();
      msgTo(uploadMsg, "Review added.");
    } catch (e) { msgTo(uploadMsg, e.message, true); }
    finally { btn.disabled = false; }
  });

  async function loadRequests() {
    if (!requestsList) return;
    requestsList.replaceChildren(placeholder("Loading…"));
    try {
      const data = await api("/api/admin/requests");
      const rows = data.requests || [];
      requestsList.replaceChildren();
      if (!rows.length) { requestsList.appendChild(placeholder("No requests.")); return; }
      const options = [["waiting", "Waiting"], ["reviewing", "In review"], ["in_progress", "In progress"], ["done", "Completed"]];
      rows.forEach(function (r) {
        const row = document.createElement("div"); row.className = "req-row";
        const main = document.createElement("div"); main.className = "req-row__main";
        main.addEventListener("click", function (e) { if (e.target.closest(".cs")) return; row.classList.toggle("is-open"); });
        const name = document.createElement("span"); name.className = "cell"; name.textContent = r.name || "—";
        const contact = document.createElement("span"); contact.className = "cell"; contact.textContent = r.contact || "—";
        const project = document.createElement("span"); project.className = "cell"; project.textContent = r.site_type || "—";
        const created = document.createElement("span"); created.className = "cell muted"; created.textContent = fmtTs(r.created_at);
        const statusWrap = document.createElement("span"); statusWrap.className = "cell";
        const sel = document.createElement("select");
        options.forEach(function (p) { const o = document.createElement("option"); o.value = p[0]; o.textContent = p[1]; sel.appendChild(o); });
        sel.value = r.status;
        sel.addEventListener("change", async function () {
          try { await api("/api/admin/requests/" + r.id + "/status", { method: "POST", body: JSON.stringify({ status: sel.value }) }); msgTo(requestsMsg, "Status saved."); loadBadges(); }
          catch (e) { msgTo(requestsMsg, e.message, true); }
        });
        statusWrap.appendChild(sel);
        const chev = document.createElement("span"); chev.className = "ap-chev"; chev.textContent = "⌄";
        main.append(name, contact, project, created, statusWrap, chev);
        const detail = document.createElement("div"); detail.className = "req-detail";
        const p1 = document.createElement("p"); const b1 = document.createElement("b"); b1.textContent = "Budget"; p1.append(b1, document.createTextNode(": " + (r.budget || "—")));
        const p2 = document.createElement("p"); const b2 = document.createElement("b"); b2.textContent = "Deadline"; p2.append(b2, document.createTextNode(": " + (r.deadline || "—")));
        const p3 = document.createElement("p"); const b3 = document.createElement("b"); b3.textContent = "Message"; p3.append(b3, document.createTextNode(": " + (r.message || "—")));
        const del = document.createElement("button"); del.type = "button"; del.className = "ap-btn"; del.textContent = "Удалить заявку";
        del.addEventListener("click", async function (event) {
          event.stopPropagation();
          if (!(await window.meowkConfirm("Удалить заявку от " + (r.name || r.contact || "клиента") + "?", { okText: "Удалить" }))) return;
          del.disabled = true;
          try { await api("/api/admin/requests/" + r.id, { method: "DELETE", body: "{}" }); msgTo(requestsMsg, "Заявка удалена."); await loadRequests(); loadBadges(); }
          catch (e) { msgTo(requestsMsg, e.message, true); del.disabled = false; }
        });
        detail.append(p1, p2, p3, del);
        row.append(main, detail);
        requestsList.appendChild(row);
      });
    } catch (e) { msgTo(requestsMsg, e.message, true); }
  }

  function setBadge(name, n) {
    const el = document.querySelector('[data-badge="' + name + '"]');
    if (!el) return;
    const val = Number(n) || 0;
    if (val <= 0) { el.textContent = ""; el.hidden = true; return; }
    el.textContent = val > 99 ? "99+" : String(val);
    el.hidden = false;
  }
  async function loadBadges() {
    try {
      const data = await api("/api/admin/stats");
      const s = data.stats || {};
      setBadge("orders", (Number(s.orders_new) || 0) + (Number(s.requests_waiting) || 0));
      setBadge("reports", s.reports_new);
      setBadge("reviews", s.reviews_pending);
      
    } catch (e) { /* ignore */ }
  }

  const reqRefresh = document.querySelector("[data-requests-refresh]");
  if (reqRefresh) reqRefresh.addEventListener("click", loadRequests);

  const localGuardBox = document.querySelector("[data-local-guard-toggle]");
  if (localGuardBox) {
    api("/api/admin/settings").then(function (data) {
      localGuardBox.checked = data.local_guard !== "off";
    }).catch(function () {});
    localGuardBox.addEventListener("change", async function () {
      const next = localGuardBox.checked ? "on" : "off";
      try {
        await api("/api/admin/settings", { method: "POST", body: JSON.stringify({ local_guard: next }) });
        msgTo(setMsgEl, "Защита обновлена в базе.");
      } catch (e) {
        localGuardBox.checked = next === "on" ? false : true;
        msgTo(setMsgEl, e.message, true);
      }
    });
  }

  applyProfile();
  api("/api/admin/me").then(function (data) {
    if (!profileName && data && data.email) { profileName = data.email.split("@")[0]; applyProfile(); }
  }).catch(function () {});

  loadOrders();
  loadRequests();
  loadBadges();
  window.setInterval(function () { if (!document.hidden) loadBadges(); }, 8000);
})();
