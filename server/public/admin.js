/* Underworld key desk — vanilla, no build step. */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const state = { token: "", products: [], keys: [], orders: [], stats: null, audit: [], view: "overview", status: "all", search: "", orderStatus: "all", orderSearch: "", toastTimer: 0 };
  const STATUS_RU = { active: "активен", expired: "истёк", revoked: "отозван" };
  const ORDER_RU = { new: "новый", contacted: "связались", paid: "оплачен", fulfilled: "выдан", cancelled: "отменён", refunded: "возврат" };
  const ACTION_RU = { "key.issue": "выпуск", "key.revoke": "отзыв", "key.reset": "сброс слотов", "key.extend": "продление" };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"\']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }
  function nf(value) { return new Intl.NumberFormat("ru-RU").format(Number(value || 0)); }
  function fmtDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", year: "numeric" }).format(date);
  }
  function fmtDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
  }
  function term(days) { return Number(days) === 3650 ? "10 лет" : nf(days) + " дн."; }
  function keyMask(row) { return row.prefix + "-•••••-•••••-" + row.last4; }
  function statusPill(status) { return '<span class="pill ' + esc(status) + '">' + esc(STATUS_RU[status] || status) + '</span>'; }

  function toast(message, isError = false) {
    const node = $("#toast");
    node.textContent = message;
    node.className = "toast is-visible" + (isError ? " is-error" : "");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { node.className = "toast"; }, 4200);
  }

  async function api(path, options = {}) {
    const headers = { "content-type": "application/json" };
    if (state.token) headers.authorization = "Bearer " + state.token;
    const init = { method: options.method || "GET", headers };
    if (options.body !== undefined) init.body = JSON.stringify(options.body);
    const response = await fetch(path, init);
    let data = {};
    try { data = await response.json(); } catch { /* empty body */ }
    if (!response.ok) {
      const error = new Error((data.error && data.error.message) || ("HTTP " + response.status));
      error.code = data.error && data.error.code;
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function errorText(error) {
    const code = error && error.code;
    if (code === "UNAUTHORIZED") return "Неверный или истёкший ADMIN_TOKEN.";
    if (code === "KEY_PEPPER_MISSING") return "На сервере не задан LICENSE_KEY_PEPPER: выпуск ключей выключен.";
    if (code === "LICENSE_KEY_MISSING") return "На сервере не задан ключ подписи лицензий.";
    if (code === "UNKNOWN_PRODUCT") return "Такого тарифа нет в каталоге.";
    if (code === "INVALID_DAYS") return "Срок должен быть от 1 до 3650 дней.";
    if (code === "INVALID_ACTIVATIONS") return "Лимит устройств должен быть от 1 до 50.";
    if (code === "KEY_NOT_FOUND") return "Ключ не найден.";
    if (code === "ORDER_NOT_FOUND") return "Заказ не найден.";
    if (code === "ORDER_ALREADY_ISSUED") return "По этому заказу ключ уже выпущен.";
    if (code === "ORDER_CLOSED") return "Отменённый заказ нельзя выдать.";
    if (code === "ORDER_FULFILLED") return "Выданный заказ нельзя вернуть в другой статус.";
    if (code === "INVALID_STATUS") return "Неизвестный статус заказа.";
    return (error && error.message) || "Не удалось выполнить запрос.";
  }

  function goLogin(message = "") {
    $("#app").hidden = true;
    $("#login").hidden = false;
    $("#admin-token").focus();
    $("#login-error").textContent = message;
  }

  async function enterApp() {
    $("#login").hidden = true;
    $("#app").hidden = false;
    $("#rail-endpoint").textContent = location.host + " /api/admin";
    await loadAll();
    setView("overview");
  }

  async function loadAll() {
    try {
      const [stats, products, keys, orders] = await Promise.all([
        api("/api/admin/stats"),
        api("/api/admin/products"),
        api("/api/admin/keys?limit=100"),
        api("/api/admin/orders?limit=100")
      ]);
      state.stats = stats;
      state.products = products.products || [];
      state.keys = keys.keys || [];
      state.orders = orders.orders || [];
      renderStats();
      renderRecent();
      renderKeys();
      renderOrders();
    } catch (error) {
      if (error.status === 401) {
        state.token = "";
        sessionStorage.removeItem("uw_admin_token");
        goLogin(errorText(error));
        return;
      }
      toast(errorText(error), true);
    }
  }

  function renderStats() {
    const licenses = (state.stats && state.stats.licenses) || {};
    const cards = [
      ["Активные ключи", licenses.active || 0, "в сроке и без отзыва"],
      ["Активации", licenses.activations || 0, "устройств сейчас"],
      ["Истекают / 7 дней", licenses.expiring7d || 0, "нужно продление"],
      ["Отозваны", licenses.revoked || 0, "новые активации закрыты"]
    ];
    $("#stats").innerHTML = cards.map((card) => (
      '<article class="stat"><div class="stat-label"><i></i>' + esc(card[0]) + '</div><b>' + nf(card[1]) + '</b><small>' + esc(card[2]) + '</small></article>'
    )).join("");
  }

  function tableMarkup(rows, compact = true) {
    if (!rows.length) return '<div class="empty">Пока пусто. Выпустите первый ключ.</div>';
    const head = compact
      ? '<thead><tr><th>Ключ</th><th>План</th><th>Статус</th><th>Устройства</th><th>До</th><th></th></tr></thead>'
      : '<thead><tr><th>Ключ</th><th>План</th><th>Статус</th><th>Устройства</th><th>E-mail</th><th>До</th><th></th></tr></thead>';
    const body = rows.map((row) => {
      const device = nf(row.activations) + " / " + nf(row.maxActivations);
      return '<tr>' +
        '<td data-label="Ключ"><div class="key-code">' + esc(row.prefix) + '<span>-•••••-•••••-</span>' + esc(row.last4) + '</div><span class="key-sub">' + esc(row.id.slice(0, 8)) + '</span></td>' +
        '<td data-label="План"><span class="mono">Pro · ' + esc(term(row.termDays)) + '</span><span class="key-sub">' + (row.productId ? esc(row.productId) : "custom") + '</span></td>' +
        '<td data-label="Статус">' + statusPill(row.status) + '</td>' +
        '<td data-label="Устройства"><span class="mono">' + esc(device) + '</span></td>' +
        (compact ? '' : '<td data-label="E-mail"><span class="mono">' + esc(row.email || "—") + '</span></td>') +
        '<td data-label="До"><span class="mono">' + esc(fmtDate(row.expiresAt)) + '</span></td>' +
        '<td data-label="Действие"><button class="row-action" data-key="' + esc(row.id) + '">открыть</button></td>' +
      '</tr>';
    }).join("");
    return '<table class="table">' + head + '<tbody>' + body + '</tbody></table>';
  }

  function renderRecent() { $("#recent-keys").innerHTML = tableMarkup(state.keys.slice(0, 6), true); }

  function filteredKeys() {
    const q = state.search.trim().toLowerCase();
    return state.keys.filter((row) => {
      if (state.status !== "all" && row.status !== state.status) return false;
      if (!q) return true;
      return [row.prefix, row.last4, row.email, row.id, row.note].some((value) => String(value || "").toLowerCase().includes(q));
    });
  }

  function renderKeys() {
    const rows = filteredKeys();
    $("#keys-count").textContent = rows.length + " из " + (state.stats && state.stats.licenses ? nf(state.stats.licenses.total) : nf(state.keys.length)) + " ключей";
    $("#keys-table").innerHTML = tableMarkup(rows, false);
  }

  function filteredOrders() {
    const q = state.orderSearch.trim().toLowerCase();
    return state.orders.filter((row) => {
      if (state.orderStatus !== "all" && row.status !== state.orderStatus) return false;
      if (!q) return true;
      return [row.id, row.telegram, row.email, row.productName, row.productId].some((value) => String(value || "").toLowerCase().includes(q));
    });
  }

  function renderOrders() {
    const rows = filteredOrders();
    const counts = (state.stats && state.stats.orders) || {};
    $("#orders-count").textContent = rows.length + " / " + nf((counts.new || 0) + (counts.contacted || 0)) + " ждут";
    if (!rows.length) {
      $("#orders-table").innerHTML = '<div class="empty">Заказов нет. Они появятся здесь после заявки с сайта.</div>';
      return;
    }
    const body = rows.map((row) => (
      '<tr><td data-label="Заказ"><span class="mono">' + esc(row.id) + '</span><span class="key-sub">' + esc(fmtDateTime(row.createdAt)) + '</span></td>' +
      '<td data-label="Тариф"><span class="mono">' + esc(row.productName || row.productId || "—") + '</span><span class="key-sub">' + nf(row.amountRub) + ' ₽</span></td>' +
      '<td data-label="Контакт"><span class="mono">' + esc(row.telegram ? "@" + row.telegram : row.email || "в чате") + '</span></td>' +
      '<td data-label="Статус"><span class="pill ' + esc(row.status) + '">' + esc(ORDER_RU[row.status] || row.status) + '</span></td>' +
      '<td data-label="Ключ"><span class="mono">' + esc(row.licenseKeyId ? row.licenseKeyId.slice(0, 8) : "—") + '</span></td>' +
      '<td data-label="Действие"><button class="row-action" data-order="' + esc(row.id) + '">открыть</button></td></tr>'
    )).join("");
    $("#orders-table").innerHTML = '<table class="table"><thead><tr><th>Заказ</th><th>Тариф</th><th>Контакт</th><th>Статус</th><th>Ключ</th><th></th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  async function openOrder(id) {
    try {
      const data = await api("/api/admin/orders/" + encodeURIComponent(id));
      const row = data.order;
      const canIssue = !row.licenseKeyId && row.status !== "cancelled" && row.status !== "refunded";
      const body = '<div class="order-summary">' +
        '<div><p class="eyebrow">ORDER ' + esc(row.id) + '</p><h2>' + esc(row.productName || row.productId) + '</h2>' +
        '<p>' + nf(row.amountRub) + ' ₽ · ' + esc(ORDER_RU[row.status] || row.status) + ' · ' + esc(fmtDateTime(row.createdAt)) + '</p></div>' +
        '<div class="order-contact"><span>Telegram</span><b>' + esc(row.telegram ? "@" + row.telegram : "не указан") + '</b><span>E-mail</span><b>' + esc(row.email || "не указан") + '</b>' +
        (row.note ? '<span>Комментарий</span><b>' + esc(row.note) + '</b>' : '') + '</div></div>' +
        (row.licenseKeyId ? '<p class="drawer-note">Ключ уже выдан: ' + esc(row.licenseKeyId) + '. Повторно он не показывается.</p>' : '') +
        '<div class="field"><label for="order-admin-note">Заметка для себя</label><input id="order-admin-note" maxlength="240" value="' + esc(row.adminNote || '') + '" placeholder="оплата, чек, комментарий" /></div>' +
        '<div class="drawer-actions">' +
          (row.status !== "fulfilled" && row.status !== "cancelled" && row.status !== "refunded" ? '<button class="btn btn-ghost" type="button" data-order-status-set="contacted">Связались</button><button class="btn btn-ghost" type="button" data-order-status-set="paid">Оплачен</button><button class="btn btn-ghost" type="button" data-order-status-set="cancelled">Отменить</button>' : '') +
          (canIssue ? '<button class="btn btn-solid" type="button" id="order-issue">Выпустить ключ</button>' : '') +
        '</div>' +
        '<p class="drawer-note">Оплата подтверждается вручную в Telegram. Сайт не списывает деньги и не подтверждает платёж автоматически.</p>';
      openDrawer("Заказ", "ORDERS / MANUAL", body);
      $$("[data-order-status-set]").forEach((button) => {
        button.onclick = async () => {
          try {
            await api("/api/admin/orders/" + row.id + "/status", { method: "PATCH", body: { status: button.dataset.orderStatusSet } });
            await loadAll();
            await openOrder(row.id);
            toast("Статус заказа обновлён.");
          } catch (error) { toast(errorText(error), true); }
        };
      });
      const issue = $("#order-issue");
      if (issue) issue.onclick = async () => {
        issue.disabled = true;
        try {
          const issued = await api("/api/admin/orders/" + row.id + "/issue", { method: "POST", body: { adminNote: $("#order-admin-note").value.trim() || undefined } });
          $("#drawer").querySelector(".drawer-body").innerHTML = '<div class="issued-box"><h3>Ключ выпущен</h3><p>Отправьте этот текст покупателю в Telegram. Ключ показывается один раз.</p><div class="issued-key"><code>' + esc(issued.key) + '</code><button class="mini-btn" data-copy="' + esc(issued.key) + '">КОПИРОВАТЬ</button></div><div class="drawer-actions"><button class="btn btn-solid" type="button" id="order-copy-message">Скопировать сообщение</button></div></div>';
          $("#order-copy-message").onclick = () => copyText(issued.message, "Сообщение скопировано");
          await loadAll();
          toast("Ключ выпущен. Отправьте его покупателю.");
        } catch (error) { toast(errorText(error), true); issue.disabled = false; }
      };
    } catch (error) { toast(errorText(error), true); }
  }

  function renderAudit() {
    if (!state.audit.length) { $("#audit-table").innerHTML = '<div class="empty">Аудит пока пуст.</div>'; return; }
    const rows = state.audit.map((row) => (
      '<tr><td data-label="Когда"><span class="mono">' + esc(fmtDateTime(row.createdAt)) + '</span></td>' +
      '<td data-label="Кто"><span class="mono">' + esc(row.actor) + '</span></td>' +
      '<td data-label="Действие"><span class="mono">' + esc(ACTION_RU[row.action] || row.action) + '</span></td>' +
      '<td data-label="Объект"><span class="mono">' + esc(row.target ? row.target.slice(0, 8) : "—") + '</span></td>' +
      '<td data-label="Детали"><span class="mono muted">' + esc(row.detail ? JSON.stringify(row.detail) : "—") + '</span></td></tr>'
    )).join("");
    $("#audit-table").innerHTML = '<table class="table"><thead><tr><th>Когда</th><th>Кто</th><th>Действие</th><th>Объект</th><th>Детали</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  async function loadAudit() {
    try {
      const data = await api("/api/admin/audit?limit=100");
      state.audit = data.audit || [];
      renderAudit();
    } catch (error) { toast(errorText(error), true); }
  }

  function setView(view) {
    state.view = view;
    $$(".nav-btn").forEach((btn) => btn.classList.toggle("is-active", btn.dataset.view === view));
    $$(".view").forEach((node) => { node.hidden = node.id !== "view-" + view; });
    const meta = { overview: ["CONTROL ROOM / 01", "Обзор"], orders: ["ORDERS / 02", "Заказы"], keys: ["KEY REGISTRY / 03", "Ключи"], audit: ["AUDIT LOG / 04", "Аудит"] }[view];
    $("#view-kicker").textContent = meta[0];
    $("#view-title").textContent = meta[1];
    if (view === "audit") loadAudit();
    if (view === "keys") renderKeys();
    if (view === "orders") renderOrders();
  }

  function openDrawer(title, kicker, body) {
    $("#drawer").innerHTML = '<div class="drawer-head"><div><p class="eyebrow">' + esc(kicker) + '</p><h2>' + esc(title) + '</h2></div><button class="close-btn" id="drawer-close" aria-label="Закрыть">×</button></div><div class="drawer-body">' + body + '</div>';
    $("#overlay").hidden = false;
    $("#drawer").hidden = false;
    $("#drawer-close").onclick = closeDrawer;
  }
  function closeDrawer() {
    $("#overlay").hidden = true;
    $("#drawer").hidden = true;
    $("#drawer").innerHTML = "";
  }

  function productOptions(selected) {
    return state.products.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === selected ? " selected" : "") + '>' + esc(p.name) + ' · ' + nf(p.priceRub) + ' ₽</option>').join("");
  }

  function openIssue() {
    const first = state.products.find((p) => p.termDays === 30 && p.maxActivations === 1) || state.products[0];
    const body = '<form id="issue-form">' +
      '<div class="field"><label for="issue-product">Тариф</label><select id="issue-product"><option value="custom">Свои параметры</option>' + productOptions(first ? first.id : "") + '</select></div>' +
      '<div id="issue-custom" hidden><div class="field-row-2"><div class="field"><label for="issue-days">Срок, дней</label><input id="issue-days" type="number" min="1" max="3650" value="30" /></div><div class="field"><label for="issue-devices">Устройств</label><input id="issue-devices" type="number" min="1" max="50" value="1" /></div></div></div>' +
      '<div class="field-row-2"><div class="field"><label for="issue-count">Сколько ключей</label><input id="issue-count" type="number" min="1" max="50" value="1" /></div><div class="field"><label for="issue-email">E-mail (необязательно)</label><input id="issue-email" type="email" placeholder="для поддержки" /></div></div>' +
      '<div class="field"><label for="issue-note">Заметка</label><input id="issue-note" maxlength="240" placeholder="заказ, канал, комментарий" /></div>' +
      '<div class="drawer-actions"><button class="btn btn-ghost" type="button" id="issue-cancel">Отмена</button><button class="btn btn-solid" type="submit" id="issue-submit">Выпустить</button></div>' +
      '<p class="drawer-note">Ключи будут показаны один раз. Сервер сохранит только хеш и последние 4 символа.</p>' +
    '</form>';
    openDrawer("Выпуск ключей", "NEW KEYS / MANUAL", body);
    const select = $("#issue-product");
    const custom = $("#issue-custom");
    const sync = () => { custom.hidden = select.value !== "custom"; };
    select.onchange = sync; sync();
    $("#issue-cancel").onclick = closeDrawer;
    $("#issue-form").onsubmit = async (event) => {
      event.preventDefault();
      const button = $("#issue-submit");
      button.disabled = true;
      const payload = {
        count: Number($("#issue-count").value || 1),
        email: $("#issue-email").value.trim() || undefined,
        note: $("#issue-note").value.trim() || undefined
      };
      if (select.value === "custom") {
        payload.days = Number($("#issue-days").value || 0);
        payload.maxActivations = Number($("#issue-devices").value || 0);
      } else {
        payload.productId = select.value;
      }
      try {
        const data = await api("/api/admin/keys", { method: "POST", body: payload });
        const keys = data.keys || [];
        const list = keys.map((item) => (
          '<div class="issued-key"><code>' + esc(item.key) + '</code><button class="mini-btn" data-copy="' + esc(item.key) + '">КОПИРОВАТЬ</button></div>'
        )).join("");
        $("#drawer").querySelector(".drawer-body").innerHTML = '<div class="issued-box"><h3>Готово: ' + keys.length + ' ' + (keys.length === 1 ? "ключ" : "ключей") + '</h3><p>Это единственный показ. Скопируйте или скачайте сейчас — потом останется только last4 и ID.</p>' + list + '<div class="drawer-actions"><button class="btn btn-ghost" type="button" id="issue-copy-all">Скопировать все</button><button class="btn btn-solid" type="button" id="issue-download">Скачать .txt</button></div></div>';
        $("#issue-copy-all").onclick = () => copyText(keys.map((item) => item.key).join("\n"), "Ключи скопированы");
        $("#issue-download").onclick = () => downloadKeys(keys);
        await loadAll();
        if (state.view === "audit") loadAudit();
        toast("Выпущено: " + keys.length + ". Ключи не будут показаны снова.");
      } catch (error) {
        toast(errorText(error), true);
        button.disabled = false;
      }
    };
  }

  async function openKey(id) {
    try {
      const data = await api("/api/admin/keys/" + encodeURIComponent(id));
      const row = data.key;
      const devices = (row.devices || []).map((device) => (
        '<div class="device"><span>' + esc(device.label) + '<small> · ' + esc(fmtDate(device.activatedAt)) + '</small></span><small>' + (device.deactivatedAt ? "слот освобождён" : "активно") + '</small></div>'
      )).join("");
      const body = '<div class="detail-grid">' +
        '<div><span>Ключ</span><code>' + esc(keyMask(row)) + '</code></div>' +
        '<div><span>ID</span><b class="mono">' + esc(row.id) + '</b></div>' +
        '<div><span>Тариф</span><b>' + esc(term(row.termDays)) + ' · ' + esc(row.maxActivations) + ' устр.</b></div>' +
        '<div><span>Статус</span><b>' + statusPill(row.status) + '</b></div>' +
        '<div><span>Выдан</span><b>' + esc(fmtDate(row.issuedAt)) + '</b></div>' +
        '<div><span>Действует до</span><b>' + esc(fmtDate(row.expiresAt)) + '</b></div>' +
        '<div><span>E-mail</span><b>' + esc(row.email || "—") + '</b></div>' +
        '<div><span>Активации</span><b>' + esc(row.activations + " / " + row.maxActivations) + '</b></div>' +
      '</div>' +
      (row.note ? '<p class="drawer-note">Заметка: ' + esc(row.note) + '</p>' : "") +
      '<p class="eyebrow" style="margin:18px 0 7px">DEVICES</p><div class="device-list">' + (devices || '<div class="empty">Нет активаций.</div>') + '</div>' +
      '<div class="field"><label for="extend-days">Продлить на дней</label><div class="field-row"><input id="extend-days" type="number" min="1" max="3650" value="30" /><button class="btn btn-ghost" type="button" data-action="extend">Продлить</button></div></div>' +
      '<div class="action-row"><button class="btn btn-ghost" type="button" data-action="reset">Сбросить слоты</button><button class="btn btn-danger" type="button" data-action="revoke">Отозвать ключ</button></div>' +
      '<div class="danger-zone"><p>Отзыв закрывает новые активации. Сброс освобождает все устройства, не меняя срок. Эти действия попадут в аудит.</p></div>';
      openDrawer("Ключ", "KEY DETAIL", body);
      $$("[data-action]", $("#drawer")).forEach((button) => {
        button.onclick = async () => {
          const action = button.dataset.action;
          let reason = "";
          if (action === "revoke") {
            reason = window.prompt("Причина отзыва (попадёт в аудит):", "manual revoke");
            if (reason === null) return;
          }
          if (action === "reset" && !window.confirm("Освободить все слоты этого ключа?")) return;
          button.disabled = true;
          try {
            if (action === "extend") {
              const days = Number($("#extend-days").value || 0);
              await api("/api/admin/keys/" + encodeURIComponent(row.id) + "/extend", { method: "POST", body: { days } });
              toast("Срок продлён на " + days + " дн.");
            } else {
              await api("/api/admin/keys/" + encodeURIComponent(row.id) + "/" + action, { method: "POST", body: { reason } });
              toast(action === "revoke" ? "Ключ отозван." : "Слоты освобождены.");
            }
            await loadAll();
            await openKey(row.id);
          } catch (error) {
            toast(errorText(error), true);
            button.disabled = false;
          }
        };
      });
    } catch (error) { toast(errorText(error), true); }
  }

  function downloadKeys(keys) {
    const text = keys.map((item) => item.key).join("\n") + "\n";
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "underworld-keys-" + new Date().toISOString().slice(0, 10) + ".txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
  }

  async function copyText(text, okMessage) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMessage);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try { document.execCommand("copy"); toast(okMessage); } catch { toast("Не удалось скопировать. Выделите ключ вручную.", true); }
      area.remove();
    }
  }

  function bind() {
    $("#login-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const token = $("#admin-token").value.trim();
      if (!token) return;
      const button = $("#login-btn");
      button.disabled = true;
      $("#login-error").textContent = "";
      state.token = token;
      try {
        await api("/api/admin/stats");
        sessionStorage.setItem("uw_admin_token", token);
        await enterApp();
      } catch (error) {
        state.token = "";
        $("#login-error").textContent = errorText(error);
      } finally { button.disabled = false; }
    });

    $$(".nav-btn").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
    $("#issue-open").addEventListener("click", openIssue);
    $("#refresh").addEventListener("click", async () => {
      await loadAll();
      if (state.view === "audit") await loadAudit();
      toast("Данные обновлены.");
    });
    $("#logout-mobile").addEventListener("click", () => $("#logout").click());
  $("#logout").addEventListener("click", () => {
      state.token = "";
      sessionStorage.removeItem("uw_admin_token");
      closeDrawer();
      goLogin("Вы вышли.");
    });
    $("#overlay").addEventListener("click", closeDrawer);
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeDrawer(); });

    $("#key-search").addEventListener("input", (event) => {
      state.search = event.target.value;
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(renderKeys, 160);
    });
    $$("#status-filter button").forEach((button) => button.addEventListener("click", () => {
      state.status = button.dataset.status;
      $$("#status-filter button").forEach((item) => item.classList.toggle("is-active", item === button));
      renderKeys();
    }));
    $("#order-search").addEventListener("input", (event) => {
      state.orderSearch = event.target.value;
      renderOrders();
    });
    $$("#order-filter button").forEach((button) => button.addEventListener("click", () => {
      state.orderStatus = button.dataset.orderStatus;
      $$("#order-filter button").forEach((item) => item.classList.toggle("is-active", item === button));
      renderOrders();
    }));

    document.addEventListener("click", (event) => {
      const keyButton = event.target.closest("[data-key]");
      if (keyButton) { openKey(keyButton.dataset.key); return; }
      const orderButton = event.target.closest("[data-order]");
      if (orderButton) { openOrder(orderButton.dataset.order); return; }
      const copyButton = event.target.closest("[data-copy]");
      if (copyButton) { copyText(copyButton.dataset.copy, "Ключ скопирован"); return; }
      const go = event.target.closest("[data-go]");
      if (go) { setView(go.dataset.go); }
    });
  }

  async function init() {
    bind();
    const saved = sessionStorage.getItem("uw_admin_token");
    if (!saved) return;
    state.token = saved;
    try {
      await api("/api/admin/stats");
      await enterApp();
    } catch {
      state.token = "";
      sessionStorage.removeItem("uw_admin_token");
      goLogin("Сессия истекла. Введите токен снова.");
    }
  }

  init();
})();