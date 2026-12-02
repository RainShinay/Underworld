(() => {
  "use strict";

  const cfg = window.UNDERWORLD_SITE || {};
  const PRICES = {
    30: [299, 399, 499, 599, 699],
    90: [749, 949, 1149, 1349, 1549],
    365: [2490, 2790, 3090, 3390, 3690],
    3650: [5990, 6490, 6990, 7490, 7990]
  };
  const LABELS = { 30: "30 дней", 90: "90 дней", 365: "365 дней", 3650: "10 лет" };
  const TERMS = [30, 90, 365, 3650];
  const state = { term: 365, devices: 1, busy: false };
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const rub = (value) => new Intl.NumberFormat("ru-RU").format(value) + " ₽";
  const deviceWord = (n) => (n === 1 ? "устройство" : n < 5 ? "устройства" : "устройств");

  let handle = String(cfg.telegramSupport || cfg.telegramUrl || "").trim();
  handle = handle.replace("https://t.me/", "").replace("http://t.me/", "").replace("@", "");
  const seller = /^[A-Za-z0-9_]{5,32}$/.test(handle) ? handle : "";
  const email = String(cfg.mail || "").trim();

  function currentProduct() {
    return {
      id: "pro-" + state.term + "-" + state.devices,
      name: "Pro · " + LABELS[state.term] + " · " + state.devices + " " + deviceWord(state.devices),
      price: PRICES[state.term][state.devices - 1]
    };
  }

  function telegramUrl(text) {
    return seller ? "https://t.me/" + seller + "?text=" + encodeURIComponent(text) : "";
  }

  function orderMessage(orderId, product) {
    const lines = [
      "Здравствуйте! Хочу купить Underworld Pro.",
      orderId ? "Заказ: " + orderId : "Заказ: новый (сайт без сервера)",
      "Тариф: " + product.name,
      "Устройств: " + state.devices,
      "Цена: " + rub(product.price),
      "",
      "Оплата и выдача ключа — в этом чате. Сайт деньги не списывает."
    ];
    const contact = $("#buyTelegram").value.trim();
    const mail = $("#buyEmail").value.trim();
    if (contact) lines.push("Мой Telegram: " + contact);
    if (mail) lines.push("E-mail для чека: " + mail);
    return lines.join("\n");
  }

  function render() {
    const product = currentProduct();
    $$("[data-term]").forEach((button) => {
      const active = Number(button.dataset.term) === state.term;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    $$("[data-device]").forEach((button) => {
      const active = Number(button.dataset.device) === state.devices;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    $("#buyPrice").textContent = rub(product.price);
    $("#buySummaryName").textContent = product.name;
    $("#buySummaryPrice").textContent = rub(product.price);
    $("#buyProductId").textContent = product.id;
    document.title = "Купить Underworld Pro — " + LABELS[state.term] + ", " + state.devices + " " + deviceWord(state.devices);
    try {
      history.replaceState(null, "", location.pathname + "?term=" + state.term + "&devices=" + state.devices);
    } catch { /* file:// and strict hosts */ }
  }

  function setResult(html) {
    const box = $("#buyResult");
    box.innerHTML = html;
    box.hidden = false;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      $("#buyFine").textContent = "Сообщение скопировано.";
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try { document.execCommand("copy"); $("#buyFine").textContent = "Сообщение скопировано."; }
      catch { $("#buyFine").textContent = "Не удалось скопировать. Выделите текст вручную."; }
      area.remove();
    }
  }

  function showDirect(product, orderId, note) {
    const message = orderMessage(orderId, product);
    const url = telegramUrl(message);
    if (!url) {
      const mailto = email ? "mailto:" + email + "?subject=" + encodeURIComponent(product.name) + "&body=" + encodeURIComponent(message) : "";
      setResult(
        "<b>Telegram продавца ещё не настроен.</b><p>" + (note || "Заявка сформирована, но отправить её некуда.") + " " +
        (mailto ? '<a href="' + mailto + '">Отправить на e-mail</a>.' : "Укажите контакт в config.js.") + "</p>"
      );
      return;
    }
    setResult(
      "<b>" + (orderId ? "Заказ создан: " + orderId : "Заявка сформирована") + "</b>" +
      "<p>" + (note || "Откройте Telegram и отправьте подготовленное сообщение продавцу.") + "</p>" +
      '<a class="btn btn-primary btn-block" href="' + url + '" target="_blank" rel="noreferrer">Открыть Telegram</a>' +
      '<button class="btn btn-ghost btn-block buy-copy" type="button" id="buyCopy">Скопировать сообщение</button>' +
      "<small>Сообщение не отправляется автоматически: его нужно отправить самому.</small>"
    );
    const copy = $("#buyCopy");
    if (copy) copy.onclick = () => copyText(message);
  }

  async function submit(event) {
    event.preventDefault();
    if (state.busy) return;
    if (!$("#buyConsent").checked) {
      $("#buyFine").textContent = "Подтвердите условия, чтобы продолжить.";
      $("#buyConsent").focus();
      return;
    }
    const product = currentProduct();
    const button = $("#buySubmit");
    let api = String(cfg.apiUrl || "").trim();
    while (api.endsWith("/")) api = api.slice(0, -1);
    state.busy = true;
    button.disabled = true;
    button.textContent = "Формируем заказ…";
    try {
      if (api) {
        let response;
        try {
          response = await fetch(api + "/api/orders", {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({
              productId: product.id,
              acceptTerms: true,
              telegram: $("#buyTelegram").value.trim(),
              email: $("#buyEmail").value.trim(),
              note: $("#buyNote").value.trim()
            }),
            signal: AbortSignal.timeout(15000)
          });
        } catch {
          showDirect(product, "", "Сервер заказов не ответил. Можно отправить сообщение напрямую — номер заказа не создан.");
          return;
        }
        let data = {};
        try { data = await response.json(); } catch { /* empty */ }
        if (!response.ok) {
          const code = data && data.error && data.error.code;
          showDirect(product, "", code === "RATE_LIMITED"
            ? "Слишком много заявок. Подождите и отправьте сообщение напрямую."
            : "Сервер не создал заказ. Можно отправить сообщение напрямую.");
          return;
        }
        const orderId = data.order && data.order.id;
        const message = orderMessage(orderId, product);
        const url = data.telegramUrl || telegramUrl(message);
        if (!url) {
          showDirect(product, orderId, "Заказ создан, но Telegram продавца не настроен на сервере.");
          return;
        }
        setResult(
          "<b>Заказ создан: " + orderId + "</b>" +
          "<p>Откройте Telegram и отправьте сообщение. Ключ выдаётся после подтверждения оплаты.</p>" +
          '<a class="btn btn-primary btn-block" href="' + url + '" target="_blank" rel="noreferrer">Открыть Telegram</a>' +
          '<button class="btn btn-ghost btn-block buy-copy" type="button" id="buyCopy">Скопировать сообщение</button>' +
          "<small>Сайт не списывает деньги и не подтверждает оплату автоматически.</small>"
        );
        const copy = $("#buyCopy");
        if (copy) copy.onclick = () => copyText(message);
      } else {
        showDirect(product, "", "Сервер заказов не подключён. Сообщение подготовлено — отправьте его продавцу в Telegram.");
      }
    } finally {
      state.busy = false;
      button.disabled = false;
      button.textContent = "Сформировать заказ";
    }
  }

  function init() {
    const params = new URLSearchParams(location.search);
    const term = Number(params.get("term"));
    const devices = Number(params.get("devices"));
    if (TERMS.includes(term)) state.term = term;
    if (Number.isInteger(devices) && devices >= 1 && devices <= 5) state.devices = devices;

    $$("[data-term]").forEach((button) => button.addEventListener("click", () => {
      state.term = Number(button.dataset.term);
      render();
    }));
    $$("[data-device]").forEach((button) => button.addEventListener("click", () => {
      state.devices = Number(button.dataset.device);
      render();
    }));
    $("#buyForm").addEventListener("submit", submit);
    if (seller) {
      const nav = $("#navTelegram");
      nav.href = "https://t.me/" + seller;
      nav.hidden = false;
      const foot = $("#footTelegram");
      foot.href = "https://t.me/" + seller;
      foot.textContent = "@" + seller;
      foot.hidden = false;
    }
    const year = $("#year");
    if (year) year.textContent = String(new Date().getFullYear());
    const mail = document.querySelector("[data-mail]");
    if (mail && email) {
      mail.href = "mailto:" + email;
      mail.textContent = email;
    }
    const nav = $("#nav");
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 12);
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    render();
  }

  init();
})();
