// Общий скрипт юридических страниц: без inline-script, чтобы работал CSP.
document.querySelectorAll("[data-year]").forEach((node) => {
  node.textContent = String(new Date().getFullYear());
});
