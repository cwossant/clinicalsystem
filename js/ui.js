/* ============================================================
   ui.js — shared UI helpers: toasts, modal, escaping
   ============================================================ */
(function (global) {
  "use strict";

  function ensureToastHost() {
    let host = document.getElementById("toasts");
    if (!host) {
      host = document.createElement("div");
      host.id = "toasts";
      document.body.appendChild(host);
    }
    return host;
  }

  function toast(message, type) {
    const host = ensureToastHost();
    const el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    const icon = type === "good" ? "✓" : type === "bad" ? "!" : "•";
    el.innerHTML = `<span class="ic">${icon}</span><span>${escapeHtml(message)}</span>`;
    host.appendChild(el);
    setTimeout(() => {
      el.style.transition = "opacity .3s, transform .3s";
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      setTimeout(() => el.remove(), 320);
    }, 2800);
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  /* Confirm modal returns a Promise<boolean> */
  function confirmModal(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const back = document.createElement("div");
      back.className = "modal-backdrop open";
      back.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true">
          <h3>${escapeHtml(opts.title || "Are you sure?")}</h3>
          <p class="sub">${escapeHtml(opts.message || "")}</p>
          <div class="modal-actions">
            <button class="btn ghost" data-act="cancel">${escapeHtml(opts.cancelText || "Cancel")}</button>
            <button class="btn ${opts.danger ? "danger" : "primary"}" data-act="ok">${escapeHtml(opts.okText || "Confirm")}</button>
          </div>
        </div>`;
      document.body.appendChild(back);
      const done = (val) => { back.remove(); resolve(val); };
      back.addEventListener("click", (e) => {
        if (e.target === back) done(false);
        const act = e.target.getAttribute("data-act");
        if (act === "ok") done(true);
        if (act === "cancel") done(false);
      });
    });
  }

  global.UI = { toast, confirmModal, escapeHtml };
})(window);
