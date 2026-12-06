/* ─────────────────────────────────────────────
   НейроЖурнал — UI-кит: иконки, модалки, тосты
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const U = {};

  /* ── Иконки (inline SVG, тонкая линия) ─────── */

  const ICONS = {
    home: "M3 10.5 12 3l9 7.5M5.5 9.5V20h13V9.5",
    calendar: "M4 6.5h16v14H4zM8 3.5v4M16 3.5v4M4 11h16",
    users: "M8.5 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.6-3.4 3.1-5.2 6-5.2s5.4 1.8 6 5.2M16.5 6.2a3 3 0 0 1 0 5.6M18 14.6c2 .6 3.2 2.3 3.5 5.4",
    wallet: "M3.5 7.5h17v12h-17zM3.5 7.5 5 4.5h11l1.5 3M15.5 13.5h3",
    more: "M6 12h.01M12 12h.01M18 12h.01",
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    check: "m4.5 12.5 5 5 10-11",
    x: "m5.5 5.5 13 13M18.5 5.5l-13 13",
    chevronLeft: "m14.5 5-7 7 7 7",
    chevronRight: "m9.5 5 7 7-7 7",
    chevronDown: "m5 9.5 7 7 7-7",
    clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3.5 2",
    phone: "M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z",
    arrowRight: "M4 12h15m-6-6 6 6-6 6",
    arrowLeft: "M20 12H5m6-6-6 6 6 6",
    move: "M4 8h11m0 0-3-3m3 3-3 3M20 16H9m0 0 3-3m-3 3 3 3",
    trash: "M4.5 7.5h15M9 7.5V4.8h6v2.7M6.5 7.5 7.5 20h9l1-12.5",
    edit: "M4.5 19.5h4L20 8a2.1 2.1 0 0 0-3-3L5.5 16.5v3Z",
    download: "M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M4.5 19.5h15",
    upload: "M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M4.5 19.5h15",
    settings: "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z M19 13.5l1.5 1-.9 3-1.8-.2a7.4 7.4 0 0 1-1.5 1.4l.2 1.8-3 .9-1-1.5a7.4 7.4 0 0 1-2 0l-1 1.5-3-.9.2-1.8a7.4 7.4 0 0 1-1.5-1.4l-1.8.2-.9-3 1.5-1a7.4 7.4 0 0 1 0-2l-1.5-1 .9-3 1.8.2a7.4 7.4 0 0 1 1.5-1.4L5.5 6l3-.9 1 1.5a7.4 7.4 0 0 1 2 0l1-1.5 3 .9-.2 1.8a7.4 7.4 0 0 1 1.5 1.4l1.8-.2.9 3-1.5 1a7.4 7.4 0 0 1 0 2Z",
    alert: "M12 8v6m0 3.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
    info: "M12 11v5m0-8.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
    search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5.5-1.5L21 21",
    filter: "M4 6h16M7 12h10M10 18h4",
    repeat: "M4.5 9.5h13l-3-3m3 3-3 3M19.5 14.5h-13l3 3m-3-3 3-3",
    card: "M3.5 7.5h17v10h-17zM3.5 11h17M7 15h3",
    copy: "M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4",
    eye: "M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Zm9.5 2.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z",
    sparkle: "M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18.3l-1.8-5.7L4.5 10.8 10.2 9 12 3.5Z",
    archive: "M3.5 5.5h17v4h-17zM5 9.5V20h14V9.5M9.5 13.5h5",
  };

  U.icon = (name, size) => {
    const path = ICONS[name] || ICONS.info;
    const s = size || 18;
    return `<svg class="icon" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"
      aria-hidden="true"><path d="${path}"/></svg>`;
  };

  U.esc = (value) =>
    String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  /* ── Тосты ─────────────────────────────────── */

  U.toast = (message, options) => {
    const opts = options || {};
    const host = document.getElementById("toasts") || document.body;
    const el = document.createElement("div");
    el.className = "toast" + (opts.tone ? ` toast--${opts.tone}` : "");
    el.innerHTML = `<span class="toast__text">${U.esc(message)}</span>`;
    if (opts.action && opts.action.label) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast__action";
      btn.textContent = opts.action.label;
      btn.addEventListener("click", () => {
        try {
          opts.action.onClick();
        } finally {
          el.remove();
        }
      });
      el.appendChild(btn);
    }
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add("is-visible"));
    const ttl = opts.ttl || (opts.action ? 8000 : 2800);
    setTimeout(() => {
      el.classList.remove("is-visible");
      setTimeout(() => el.remove(), 260);
    }, ttl);
    return el;
  };

  /* ── Модальные окна ────────────────────────── */

  let openModals = 0;

  U.closeTopModal = () => {
    const list = document.querySelectorAll(".modal.is-open");
    const last = list[list.length - 1];
    if (last) {
      const close = last.__close;
      if (close) close();
    }
  };

  /**
   * modal({ title, subtitle, body, actions, size, onMount(api), dismissible })
   */
  U.modal = (config) => {
    const cfg = config || {};
    const overlay = document.createElement("div");
    overlay.className = "modal";

    const panel = document.createElement("div");
    panel.className = `modal__panel modal__panel--${cfg.size || "md"}`;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");

    const head = document.createElement("div");
    head.className = "modal__head";
    head.innerHTML = `
      <div>
        <h2 class="modal__title">${U.esc(cfg.title || "")}</h2>
        ${cfg.subtitle ? `<p class="modal__subtitle">${U.esc(cfg.subtitle)}</p>` : ""}
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Закрыть">${U.icon("x")}</button>`;

    const body = document.createElement("div");
    body.className = "modal__body";
    if (cfg.body instanceof Node) body.appendChild(cfg.body);
    else body.innerHTML = cfg.body || "";

    panel.appendChild(head);
    panel.appendChild(body);

    let actionsEl = null;
    if (cfg.actions && cfg.actions.length) {
      actionsEl = document.createElement("div");
      actionsEl.className = "modal__actions";
      cfg.actions.forEach((action) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `btn ${action.variant || "soft"}`;
        btn.textContent = action.label;
        if (action.danger) btn.classList.add("btn--danger");
        btn.addEventListener("click", () => {
          if (action.onClick) action.onClick({ close: api.close, panel, body });
        });
        actionsEl.appendChild(btn);
      });
      panel.appendChild(actionsEl);
    }

    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    const api = {
      overlay,
      panel,
      body,
      close: () => {
        if (!overlay.classList.contains("is-open")) return;
        overlay.classList.remove("is-open");
        openModals = Math.max(0, openModals - 1);
        document.documentElement.classList.toggle("has-modal", openModals > 0);
        setTimeout(() => overlay.remove(), 200);
        if (cfg.onClose) cfg.onClose();
      },
    };
    overlay.__close = api.close;

    const requestClose = () => {
      if (cfg.dismissible === false) return;
      api.close();
    };

    head.querySelector("[data-close]").addEventListener("click", requestClose);
    overlay.addEventListener("mousedown", (event) => {
      if (event.target === overlay) requestClose();
    });

    requestAnimationFrame(() => {
      overlay.classList.add("is-open");
      openModals += 1;
      document.documentElement.classList.add("has-modal");
      const focusable = panel.querySelector("input, select, textarea, button");
      if (focusable && !cfg.noAutoFocus) focusable.focus({ preventScroll: true });
    });

    if (cfg.onMount) cfg.onMount(api);
    return api;
  };

  U.confirm = (config) =>
    new Promise((resolve) => {
      const cfg = config || {};
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const modal = U.modal({
        title: cfg.title || "Подтвердить",
        subtitle: cfg.subtitle,
        body: `<p class="confirm__text">${cfg.message || ""}</p>`,
        size: "sm",
        dismissible: true,
        onClose: () => finish(false),
        actions: [
          { label: cfg.cancelLabel || "Отмена", variant: "ghost", onClick: ({ close }) => { finish(false); close(); } },
          {
            label: cfg.confirmLabel || "Подтвердить",
            variant: cfg.tone === "danger" ? "primary btn--danger" : "primary",
            onClick: ({ close }) => { finish(true); close(); },
          },
        ],
      });
      modal.overlay.addEventListener("mousedown", (event) => {
        if (event.target === modal.overlay) finish(false);
      });
    });

  /* ── Мелкие помощники форм ─────────────────── */

  U.field = (label, control, hint) => `
    <label class="field">
      <span class="field__label">${U.esc(label)}</span>
      ${control}
      ${hint ? `<span class="field__hint">${hint}</span>` : ""}
    </label>`;

  U.statusBadge = (session) => {
    const meta = root.NJ.domain.displayStatus(session);
    return `<span class="badge badge--${meta.tone}">${U.esc(meta.short)}</span>`;
  };

  U.avatar = (child, size) => {
    const initials = `${(child.firstName || "?").slice(0, 1)}${(child.lastName || "").slice(0, 1)}`.toUpperCase();
    const hue = hashHue(child.id || child.firstName || "");
    const s = size || 40;
    return `<span class="avatar" style="--avatar-hue:${hue};width:${s}px;height:${s}px;font-size:${Math.round(s * 0.38)}px">${U.esc(initials)}</span>`;
  };

  function hashHue(str) {
    let h = 0;
    for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) % 360;
    return h;
  }

  U.empty = (title, text, actionHtml) => `
    <div class="empty">
      <div class="empty__mark">${U.icon("sparkle", 22)}</div>
      <p class="empty__title">${U.esc(title)}</p>
      ${text ? `<p class="empty__text">${U.esc(text)}</p>` : ""}
      ${actionHtml || ""}
    </div>`;

  U.escapeStack = [];

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const list = document.querySelectorAll(".modal.is-open");
      if (list.length) {
        const top = list[list.length - 1];
        if (top.__close) top.__close();
      }
    }
  });

  root.NJ = root.NJ || {};
  root.NJ.ui = U;
})(typeof window !== "undefined" ? window : globalThis);
