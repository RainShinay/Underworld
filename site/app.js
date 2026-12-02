(function () {
  "use strict";
  const cfg = window.UNDERWORLD_SITE || {};
  const $ = (s, root) => (root || document).querySelector(s);
  const $$ = (s, root) => Array.from((root || document).querySelectorAll(s));
  const toastEl = $("#toast");
  let toastTimer = 0;

  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3600);
  }

  function available(url) {
    return typeof url === "string" && url.trim().length > 0;
  }


  // ---- Canonical и og:url из config.js ---------------------------------
  // canonical строится от текущего пути, а не от корня: у инструкций
  // отдельные URL, и поисковик должен видеть каждую страницу самостоятельной.
  const siteUrl = String(cfg.siteUrl || "").trim();
  if (siteUrl) {
    try {
      const base = new URL(siteUrl);
      const path = window.location.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
      const url = new URL(base.toString());
      url.pathname = path;
      url.search = "";
      url.hash = "";
      const href = url.toString();
      let canonical = document.querySelector('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.appendChild(canonical);
      }
      canonical.href = href;
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute("content", href);
      // Картинка всегда лежит в корне site/, а не рядом с вложенной страницей.
      const image = new URL("assets/home.jpg", base).toString();
      $$('meta[property="og:image"], meta[name="twitter:image"]').forEach((meta) => {
        meta.setAttribute("content", image);
      });
    } catch (error) {
      // Некорректный URL не должен ломать страницу.
    }
  }
  // ---- Ссылки на релизы -------------------------------------------------
  const downloadUrl = cfg.downloadUrl || "";
  const portableUrl = cfg.portableUrl || "";
  $$("[data-download]").forEach((a) => {
    if (available(downloadUrl)) {
      a.href = downloadUrl;
      a.setAttribute("rel", "noreferrer");
    }
  });
  const heroDownload = $("[data-download-hero]");
  if (heroDownload) {
    const dot = $(".win-dot", heroDownload);
    heroDownload.replaceChildren(
      ...(dot ? [dot] : []),
      document.createTextNode(available(downloadUrl) ? " Скачать для Windows" : " Скачать скоро")
    );
    heroDownload.classList.toggle("is-pending", !available(downloadUrl));
  }
  const main = $("#downloadMain");
  const portable = $("#downloadPortable");
  if (main && available(downloadUrl)) {
    main.href = downloadUrl;
    main.textContent = "Скачать установщик";
    main.classList.remove("is-disabled");
  }
  if (portable) {
    if (available(portableUrl)) {
      portable.href = portableUrl;
      portable.setAttribute("rel", "noreferrer");
      portable.classList.remove("is-disabled");
    } else {
      portable.classList.add("is-disabled");
      portable.setAttribute("aria-disabled", "true");
    }
  }
  if (!available(downloadUrl)) {
    $$("#downloadMain, #downloadPortable").forEach((a) => {
      a.classList.add("is-disabled");
      a.setAttribute("aria-disabled", "true");
      a.addEventListener("click", (e) => {
        e.preventDefault();
        toast("Сборка готовится. Ссылка появится после первого релиза.");
      });
    });
    if (main) main.textContent = "Скачать скоро";
    if (portable && !available(portableUrl)) portable.textContent = "Portable · скоро";
  }
  const buildNote = $("#buildNote");
  if (buildNote) {
    buildNote.textContent = available(downloadUrl)
      ? "актуальная сборка"
      : "сборка готовится к релизу";
    buildNote.style.color = available(downloadUrl) ? "var(--accent)" : "";
  }
  const note = $("#downloadNote");
  if (note && available(downloadUrl)) {
    note.textContent = "Проверьте SHA-256 и подпись рядом с файлом. Установщик не требует аккаунта.";
    note.style.color = "var(--muted-2)";
  }
  const sha = $("#shaLabel");
  if (sha) sha.textContent = cfg.sha256 || "SHA-256 появится после сборки";
  if ($("#versionLabel") && cfg.version) $("#versionLabel").textContent = "v" + cfg.version;
  if ($("#sizeLabel") && cfg.size) $("#sizeLabel").textContent = cfg.size;

  // ---- Внешние ссылки ---------------------------------------------------
  const telegramHref = cfg.telegramUrl ||
    (cfg.telegramSupport ? "https://t.me/" + String(cfg.telegramSupport).replace(/^@/, "") : "");
  [["githubUrl", "[data-github]"], [telegramHref, "[data-telegram]"]].forEach(([href, sel]) => {
    if (!available(href)) return;
    $$(sel).forEach((a) => {
      a.href = href;
      a.target = "_blank";
      a.rel = "noreferrer";
    });
  });
  if (cfg.mail) $$("[data-mail]").forEach((a) => (a.href = "mailto:" + cfg.mail));
  $$("[data-github], [data-telegram]").forEach((a) => {
    if (a.getAttribute("href") === "#") {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        toast("Контакт появится после настройки config.js.");
      });
    }
  });

  // ---- Pro --------------------------------------------------------------
  // Цены совпадают с серверным каталогом. Кнопка ведёт на страницу заказа,
  // где оплата и выдача происходят вручную в Telegram; платёж не имитируется.
  const priceMatrix = {
    30: { 1: 299, 2: 399, 3: 499, 4: 599, 5: 699 },
    90: { 1: 749, 2: 949, 3: 1149, 4: 1349, 5: 1549 },
    365: { 1: 2490, 2: 2790, 3: 3090, 4: 3390, 5: 3690 },
    3650: { 1: 5990, 2: 6490, 3: 6990, 4: 7490, 5: 7990 }
  };
  const termLabel = { 30: "30 дней", 90: "90 дней", 365: "365 дней", 3650: "10 лет" };
  const deviceWord = (n) => (n === 1 ? "устройство" : n < 5 ? "устройства" : "устройств");
  const rub = (n) => new Intl.NumberFormat("ru-RU").format(n) + " ₽";
  let selectedDevices = 1;

  const orderHref = (term, devices) => "/buy.html?term=" + term + "&devices=" + devices;

  const updatePricing = () => {
    $$("[data-device]").forEach((button) => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.device) === selectedDevices));
    });
    $$("[data-term]").forEach((card) => {
      const term = Number(card.dataset.term);
      const price = priceMatrix[term]?.[selectedDevices];
      if (!price) return;
      const priceNode = card.querySelector("[data-price]");
      const deviceNode = card.querySelector("[data-device-label]");
      const orderNode = card.querySelector("[data-order]");
      if (priceNode) priceNode.textContent = rub(price);
      if (deviceNode) deviceNode.textContent = selectedDevices + " " + deviceWord(selectedDevices);
      if (orderNode) orderNode.href = orderHref(term, selectedDevices);
    });
  };

  $$("[data-device]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedDevices = Number(button.dataset.device) || 1;
      updatePricing();
    });
  });
  updatePricing();

  // ---- Чаевые -----------------------------------------------------------
  const tipsSbp = $("#tipsSbp");
  const tipsMeta = $("#tipsMeta");
  if (tipsSbp && available(cfg.tipsSbp)) tipsSbp.textContent = cfg.tipsSbp;
  if (tipsMeta && available(cfg.tipsSbp)) {
    tipsMeta.textContent = "Перевод по номеру через СБП или на карту. Только добровольно.";
  }
  const tipsLink = $("#tipsLink");
  if (tipsLink && available(cfg.tipsUrl)) {
    tipsLink.href = cfg.tipsUrl;
    tipsLink.hidden = false;
    tipsLink.target = "_blank";
    tipsLink.rel = "noreferrer";
  }
  const copyTips = $("#copyTips");
  if (copyTips) {
    copyTips.addEventListener("click", async () => {
      if (!available(cfg.tipsSbp)) {
        toast("Реквизиты появятся здесь после настройки.");
        return;
      }
      try {
        await navigator.clipboard.writeText(cfg.tipsSbp);
        copyTips.textContent = "Скопировано";
        setTimeout(() => (copyTips.textContent = "Скопировать"), 1800);
      } catch {
        toast("Не удалось скопировать — выделите номер вручную.");
      }
    });
  }

  // ---- Навигация --------------------------------------------------------
  const nav = $(".nav");
  const navToggle = $("#navToggle");
  const navLinks = $("#navLinks");
  if (nav) {
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 14);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }
  if (navToggle && navLinks) {
    navToggle.addEventListener("click", () => {
      const open = navLinks.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(open));
    });
    $$("a", navLinks).forEach((a) =>
      a.addEventListener("click", () => {
        navLinks.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      })
    );
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && navLinks.classList.contains("open")) {
        navLinks.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.focus();
      }
    });
  }
  const year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());

  // ---- Прогресс прокрутки ------------------------------------------------
  const progress = $("#scrollProgress");
  if (progress) {
    const onProgress = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      progress.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
    };
    onProgress();
    window.addEventListener("scroll", onProgress, { passive: true });
    window.addEventListener("resize", onProgress);
  }

  // ---- Активный пункт меню -----------------------------------------------
  const navAnchors = navLinks ? $$("a[href^='#']", navLinks) : [];
  if (navAnchors.length && "IntersectionObserver" in window) {
    const byId = new Map();
    navAnchors.forEach((a) => byId.set(a.getAttribute("href").slice(1), a));
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navAnchors.forEach((a) => a.classList.remove("active"));
          const link = byId.get(entry.target.id);
          if (link) link.classList.add("active");
        });
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0 }
    );
    $$("section[id]").forEach((section) => {
      if (byId.has(section.id)) spy.observe(section);
    });
  }

  // ---- Живая проверка сети -----------------------------------------------
  const netRun = $("#netRun");
  const netRows = $$("[data-net]");
  const netStatus = $("#netStatus");
  const netTime = $("#netTime");
  const netDot = $("#netDot");
  if (netRun && netRows.length && netStatus && netDot) {
    const endpoints = {
      doh: {
        url: "https://cloudflare-dns.com/dns-query?name=example.com&type=A",
        init: { headers: { accept: "application/dns-json" } }
      },
      github: {
        url: "https://api.github.com/zen",
        init: { headers: { accept: "text/plain" } }
      },
      cloudflare: {
        url: "https://cloudflare.com/cdn-cgi/trace",
        init: { mode: "no-cors" }
      }
    };
    const tone = (ms) => (ms < 150 ? "fast" : ms < 400 ? "mid" : "slow");
    const runOne = async (row) => {
      const endpoint = endpoints[row.dataset.net];
      const value = $("[data-net-value]", row);
      const meter = $(".net-check-meter i", row);
      if (!endpoint || !value || !meter) return null;
      row.classList.remove("fast", "mid", "slow", "fail");
      row.classList.add("loading");
      value.textContent = "…";
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const start = performance.now();
      try {
        await fetch(endpoint.url, {
          ...endpoint.init,
          cache: "no-store",
          signal: controller.signal
        });
        const ms = Math.round(performance.now() - start);
        value.textContent = ms + " мс";
        meter.style.width = Math.min(100, Math.max(8, (ms / 700) * 100)) + "%";
        row.classList.add(tone(ms));
        return ms;
      } catch {
        value.textContent = "нет ответа";
        meter.style.width = "100%";
        row.classList.add("fail");
        return null;
      } finally {
        clearTimeout(timer);
        row.classList.remove("loading");
      }
    };
    let running = false;
    const runChecks = async () => {
      if (running) return;
      running = true;
      netRun.disabled = true;
      netRun.textContent = "Проверяем…";
      netStatus.textContent = "Проверяем сеть";
      netDot.className = "net-live-dot is-busy";
      if (netTime) netTime.textContent = "—";
      netRows.forEach((row) => {
        const value = $("[data-net-value]", row);
        const meter = $(".net-check-meter i", row);
        if (value) value.textContent = "…";
        if (meter) meter.style.width = "0";
      });
      const results = await Promise.all(netRows.map(runOne));
      const alive = results.filter((ms) => ms !== null).length;
      netStatus.textContent = alive === 3 ? "Сеть доступна" : alive > 0 ? "Доступна частично" : "Нет ответа";
      netDot.className = "net-live-dot " + (alive === 3 ? "is-ok" : alive > 0 ? "is-warn" : "is-fail");
      if (netTime) {
        netTime.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      }
      netRun.disabled = false;
      netRun.textContent = "Проверить снова";
      running = false;
    };
    netRun.addEventListener("click", runChecks);
    // Внешние запросы отправляются только по явному нажатию, не при прокрутке.
  }

  // ---- Демонстрация выбора региона ---------------------------------------
  const regionGrid = $("#regionGrid");
  const regionValue = $("#regionValue");
  const regionNote = $("#regionNote");
  if (regionGrid && regionValue && regionNote) {
    const chips = $$(".region-chip", regionGrid);
    const tabs = $$("[data-region-mode]");
    let mode = "direct";
    let selected = null;
    const render = () => {
      chips.forEach((chip) => {
        const active = mode === "cfon" && chip.dataset.region === selected;
        chip.classList.toggle("is-active", active);
        chip.setAttribute("aria-pressed", String(active));
        chip.disabled = mode !== "cfon";
      });
      regionGrid.classList.toggle("is-disabled", mode !== "cfon");
      tabs.forEach((tab) => {
        const on = tab.dataset.regionMode === mode;
        tab.classList.toggle("is-active", on);
        tab.setAttribute("aria-pressed", String(on));
      });
      if (mode === "direct") {
        regionValue.textContent = "Авто · ближайший colo";
        regionNote.textContent =
          "Cloudflare выбирает узел сам. Страну выхода в Direct указать нельзя — это ограничение бесплатного WARP.";
        return;
      }
      if (!selected) {
        regionValue.textContent = "Выберите страну";
        regionNote.textContent =
          "Выбор страны доступен без WARP+ через Psiphon. Нажмите на страну выше.";
        return;
      }
      const chip = chips.find((item) => item.dataset.region === selected);
      regionValue.textContent = selected + " · " + (chip ? chip.dataset.name : selected);
      regionNote.textContent =
        "Приложение перезапустит туннель и сверит фактический LOC с выбранной страной. Если узел не совпал — покажет это честно.";
    };
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        mode = tab.dataset.regionMode;
        if (mode === "cfon" && !selected) selected = "DE";
        render();
      });
    });
    chips.forEach((chip) => {
      chip.addEventListener("click", () => {
        if (mode !== "cfon") return;
        selected = chip.dataset.region;
        render();
      });
    });
    render();
  }

  // ---- Быстрая помощь: симптомы ---------------------------------------
  const TRIAGE = {
    discord: {
      kicker: "СИМПТОМ · 01",
      title: "Discord не грузится или рвёт звонки",
      text: "Чаще всего это TLS/QUIC-фильтрация провайдера. Не меняйте DNS наугад — начните со стратегии Zapret и проверки доступности.",
      steps: [
        "Запустите диагностику: она покажет HTTP-статус Discord и DNS.",
        "Откройте Zapret и прогоните тест стратегий — приложение применит рабочую.",
        "Если провайдер режет UDP, включите WARP и проверьте фактический выход."
      ]
    },
    telegram: {
      kicker: "СИМПТОМ · 02",
      title: "Telegram висит на «Соединение…»",
      text: "Клиент не может установить MTProto-соединение. Локальный WS-прокси поднимает туннель и показывает порт, статус и хвост логов.",
      steps: [
        "Запустите Telegram WS Proxy на localhost:1443.",
        "Проверьте статус процесса и последние строки лога.",
        "Если соединения рвутся, смените порт и повторите проверку."
      ]
    },
    warp: {
      kicker: "СИМПТОМ · 03",
      title: "WARP не подключается",
      text: "Приложение не подделывает успех: покажет ошибку, фактический IP и colo. WARP может быть ограничен на стороне провайдера.",
      steps: [
        "Проверьте endpoint и состояние warp-plus в разделе WARP.",
        "Попробуйте Direct, затем Psiphon: это разные пути выхода.",
        "После подключения сверьте LOC и COLO — они видны на том же экране."
      ]
    },
    region: {
      kicker: "СИМПТОМ · 04",
      title: "Нужен выход в другой стране",
      text: "В Direct Cloudflare выбирает ближайший узел сам. Psiphon (cfon) даёт выбор страны без WARP+, но скорость зависит от узла.",
      steps: [
        "Выберите страну в блоке «Регион без WARP+».",
        "Нажмите «Применить и проверить» — приложение перезапустит туннель.",
        "Сверьте фактический LOC с выбранной страной: совпадение видно сразу."
      ]
    }
  };
  const triagePanel = $("#triagePanel");
  const triageTitle = $("#triageTitle");
  const triageText = $("#triageText");
  const triageSteps = $("#triageSteps");
  const triageKicker = $("#triageKicker");
  if (triagePanel && triageTitle && triageText && triageSteps && triageKicker) {
    const tabs = $$("[data-triage]");
    const renderTriage = (key) => {
      const item = TRIAGE[key];
      if (!item) return;
      tabs.forEach((tab) => {
        const on = tab.dataset.triage === key;
        tab.classList.toggle("is-active", on);
        tab.setAttribute("aria-selected", on ? "true" : "false");
      });
      triageKicker.textContent = item.kicker;
      triageTitle.textContent = item.title;
      triageText.textContent = item.text;
      triageSteps.replaceChildren(
        ...item.steps.map((step) => {
          const li = document.createElement("li");
          li.textContent = step;
          return li;
        })
      );
      triagePanel.classList.remove("is-switching");
      void triagePanel.offsetWidth;
      triagePanel.classList.add("is-switching");
    };
    tabs.forEach((tab) => tab.addEventListener("click", () => renderTriage(tab.dataset.triage)));
    renderTriage("discord");
  }

  // ---- Поделиться -------------------------------------------------------
  const shareUrl = () => location.href.split("#")[0];
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      toast("Ссылка скопирована");
    } catch (error) {
      toast("Не удалось скопировать — выделите адрес в строке браузера.");
    }
  };
  const shareBtn = $("#shareSite");
  if (shareBtn) {
    shareBtn.addEventListener("click", async () => {
      const data = {
        title: "Underworld — сеть под контролем",
        text: "WARP с выбором региона без WARP+, Zapret, Telegram WS и диагностика для Windows.",
        url: shareUrl()
      };
      if (navigator.share) {
        try {
          await navigator.share(data);
          return;
        } catch (error) {
          if (error && error.name === "AbortError") return;
        }
      }
      await copyLink();
    });
  }
  const copyBtn = $("#copySite");
  if (copyBtn) copyBtn.addEventListener("click", copyLink);
  // ---- Первый визит: короткая инструкция с пропуском ---------------------
  const tour = $("#siteTour");
  if (tour) {
    const TOUR_KEY = "underworld.site.tour.v1";
    let tourSeen = false;
    try {
      tourSeen = localStorage.getItem(TOUR_KEY) === "1";
    } catch {
      // localStorage может быть недоступен в приватном режиме.
    }
    const forceTour = new URLSearchParams(location.search).has("tour");
    const steps = [
      {
        title: "Один центр вместо пяти утилит",
        text: "Underworld собирает WARP, Zapret, Telegram WS, hosts и диагностику в одном окне. Никаких облачных профилей по умолчанию.",
        points: ["WARP с выбором региона", "Zapret-профили для Discord и YouTube", "Локальные логи и снимки настроек"]
      },
      {
        title: "Сначала проверка — потом изменения",
        text: "Перед сменой стратегии посмотрите диагностику и сохраните снимок. Так можно вернуться к рабочему состоянию за один клик.",
        points: ["Проверка DNS и доступности", "Снимки конфигурации", "Понятные ошибки без магии"]
      },
      {
        title: "Можно начинать",
        text: "Скачайте сборку для Windows, запустите от администратора и выберите профиль. Pro — по желанию: базовые функции остаются бесплатными.",
        points: ["Установщик и portable", "Ключ активируется в приложении", "Аккаунт не обязателен"]
      }
    ];
    const tourTitle = $("#siteTourTitle");
    const tourBody = $("#siteTourBody");
    const tourStep = $("#siteTourStep");
    const tourPoints = $("#siteTourPoints");
    const tourDots = $("#siteTourDots");
    const tourNext = $("#siteTourNext");
    let tourIndex = 0;
    let lastFocus = null;
    let tourOpen = false;

    const renderTour = () => {
      const item = steps[tourIndex];
      if (!item) return;
      tourStep.textContent = String(tourIndex + 1).padStart(2, "0") + " / " + String(steps.length).padStart(2, "0");
      tourTitle.textContent = item.title;
      tourBody.textContent = item.text;
      tourPoints.replaceChildren(
        ...item.points.map((point) => {
          const li = document.createElement("li");
          li.textContent = point;
          return li;
        })
      );
      tourDots.replaceChildren(
        ...steps.map((_, index) => {
          const dot = document.createElement("i");
          dot.className = index === tourIndex ? "is-active" : "";
          return dot;
        })
      );
      tourNext.textContent = tourIndex === steps.length - 1 ? "Понятно" : "Далее";
    };

    const closeTour = () => {
      if (!tourOpen) return;
      tourOpen = false;
      tour.hidden = true;
      document.body.classList.remove("tour-open");
      try {
        localStorage.setItem(TOUR_KEY, "1");
      } catch {
        // Ничего не ломаем, если хранилище недоступно.
      }
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    };

    const openTour = () => {
      tourOpen = true;
      lastFocus = document.activeElement;
      tour.hidden = false;
      document.body.classList.add("tour-open");
      renderTour();
      requestAnimationFrame(() => tourNext.focus({ preventScroll: true }));
    };

    $$("[data-tour-skip]").forEach((button) => button.addEventListener("click", closeTour));
    tourNext.addEventListener("click", () => {
      if (tourIndex === steps.length - 1) {
        closeTour();
        return;
      }
      tourIndex += 1;
      renderTour();
    });
    tour.addEventListener("click", (event) => {
      if (event.target === tour) closeTour();
    });
    document.addEventListener("keydown", (event) => {
      if (!tourOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeTour();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = $$("button", tour);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    if (!tourSeen || forceTour) openTour();
  }

  // ---- Появление секций -------------------------------------------------
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const items = $$(".reveal");
  if (reduced || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("in"));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px" }
    );
    items.forEach((el) => io.observe(el));
  }

  // Мягкий параллакс только для мыши: на тач-устройствах не включаем.
  const visual = $(".hero-visual");
  if (visual && !reduced && window.matchMedia("(pointer:fine)").matches) {
    const frame = $(".shot-frame", visual);
    visual.addEventListener("pointermove", (e) => {
      const r = visual.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      frame.style.transform = "rotateY(" + (x * 3.2).toFixed(2) + "deg) rotateX(" + (-y * 2.2).toFixed(2) + "deg)";
    });
    visual.addEventListener("pointerleave", () => {
      frame.style.transform = "";
    });
  }
})();
