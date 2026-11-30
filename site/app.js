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

  // ---- Ссылки на релизы -------------------------------------------------
  const downloadUrl = cfg.downloadUrl || "";
  const portableUrl = cfg.portableUrl || "";
  $$("[data-download]").forEach((a) => {
    if (available(downloadUrl)) {
      a.href = downloadUrl;
      a.setAttribute("rel", "noreferrer");
    }
  });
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
  [["githubUrl", "[data-github]"], ["telegramUrl", "[data-telegram]"]].forEach(([key, sel]) => {
    if (!available(cfg[key])) return;
    $$(sel).forEach((a) => {
      a.href = cfg[key];
      a.target = "_blank";
      a.rel = "noreferrer";
    });
  });
  if (cfg.mail) $$("[data-mail]").forEach((a) => (a.href = "mailto:" + cfg.mail));
  $$("[data-github], [data-telegram]").forEach((a) => {
    if (a.getAttribute("href") === "#") {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        toast("Ссылка появится после публикации репозитория.");
      });
    }
  });

  // ---- Pro --------------------------------------------------------------
  $$("[data-purchase]").forEach((b) => {
    if (available(cfg.purchaseUrl)) {
      b.addEventListener("click", () => window.open(cfg.purchaseUrl, "_blank", "noopener"));
    } else {
      b.addEventListener("click", () =>
        toast("Оплата ещё не подключена. Для проверки используйте демо-ключ в приложении.")
      );
    }
  });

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
  }
  const year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());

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
