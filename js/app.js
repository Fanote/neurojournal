/* ─────────────────────────────────────────────
   НейроЖурнал — приложение: маршрутизация и каркас
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;

  const app = {};

  let current = { path: "home", params: new URLSearchParams() };

  /* ── Маршруты ──────────────────────────────── */

  function parseHash() {
    const raw = (location.hash || "#/home").replace(/^#\/?/, "");
    const [pathPart, queryPart] = raw.split("?");
    const parts = pathPart.split("/").filter(Boolean);
    return {
      path: parts[0] || "home",
      id: parts[1] || null,
      params: new URLSearchParams(queryPart || ""),
    };
  }

  app.param = (name, fallback) => {
    const value = current.params.get(name);
    return value === null || value === "" ? fallback : value;
  };

  app.go = (path) => {
    if (location.hash === `#/${path}`) render();
    else location.hash = `#/${path}`;
  };

  app.refresh = () => render();

  app.date = () => app.param("date", D.todayISO());

  /* ── Заголовки и быстрые действия ──────────── */

  function pageHead(view) {
    const actions = (view.actions || [])
      .map(
        (action, i) =>
          `<button type="button" class="btn ${action.variant || "soft"} ${action.compact ? "btn--sm" : ""}" data-action="${i}">
            ${action.icon ? U.icon(action.icon, 16) : ""}${U.esc(action.label)}
          </button>`,
      )
      .join("");

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__title">${U.esc(view.title || "")}</h1>
          ${view.subtitle ? `<p class="page-head__sub">${view.subtitle}</p>` : ""}
        </div>
        ${actions ? `<div class="page-head__actions">${actions}</div>` : ""}
      </div>`;
  }

  /* ── Рендер ────────────────────────────────── */

  function render() {
    current = parseHash();
    const viewName = current.path === "child" ? "child" : current.path;
    const view = root.NJ.views[viewName] || root.NJ.views.home;

    const host = document.getElementById("view");
    let result;
    try {
      result = view.render({
        id: current.id,
        params: current.params,
        path: current.path,
      });
    } catch (err) {
      console.error(err);
      result = {
        title: "Что-то пошло не так",
        html: `<div class="banner banner--danger">${U.icon("alert", 18)}<div>Ошибка отрисовки экрана: ${U.esc(err.message)}</div></div>`,
      };
    }

    host.innerHTML = pageHead(result) + `<div class="view-body fade-in">${result.html || ""}</div>`;

    // Кнопки в заголовке
    (result.actions || []).forEach((action, i) => {
      const btn = host.querySelector(`[data-action="${i}"]`);
      if (btn && action.onClick) btn.addEventListener("click", () => action.onClick());
    });

    // Важно: mount получает СВЕЖИЙ узел .view-body, а не постоянный #view.
    // Иначе обработчики кликов накапливались бы с каждым переходом,
    // и одно нажатие открывало бы десяток одинаковых карточек.
    const body = host.querySelector(".view-body");
    if (result.mount) {
      try {
        result.mount(body || host);
      } catch (err) {
        console.error("mount error", err);
      }
    }

    updateChrome(viewName, result);
    window.scrollTo({ top: 0, behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
  }

  function updateChrome(viewName, view) {
    document.querySelectorAll("[data-nav]").forEach((el) => {
      const target = el.getAttribute("data-nav");
      const active =
        target === viewName ||
        (viewName === "child" && target === "children") ||
        (viewName === "more" && ["subscriptions", "journal", "settings"].includes(target));
      el.classList.toggle("is-active", active);
    });

    const titleEl = document.getElementById("topbar-title");
    if (titleEl) titleEl.textContent = view && view.title ? view.title : "НейроЖурнал";

    // Быстрые действия в мобильном топбаре
    const actionsEl = document.getElementById("topbar-actions");
    if (actionsEl) {
      const actions = (view && view.actions) || [];
      actionsEl.innerHTML = "";
      actions.slice(0, 2).forEach((action) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "icon-btn";
        btn.setAttribute("aria-label", action.label);
        btn.title = action.label;
        btn.innerHTML = U.icon(action.icon || "plus", 20);
        btn.addEventListener("click", () => action.onClick && action.onClick());
        actionsEl.appendChild(btn);
      });
    }

    const stats = document.getElementById("sidebar-stats");
    if (stats) {
      const children = store.listChildren().length;
      const today = store.sessionsForDay(D.todayISO()).filter((s) => s.status === "planned").length;
      stats.textContent = `${children} ${D.plural(children, ["ребёнок", "ребёнка", "детей"])} · сегодня ${today} ${D.plural(today, ["занятие", "занятия", "занятий"])}`;
    }
  }

  /* ── Инициализация ─────────────────────────── */

  function boot() {
    store.init();

    // Первый запуск: заполняем реальное расписание специалиста
    let seeded = null;
    let upgraded = null;
    if (root.NJ.seed) {
      try {
        if (root.NJ.seed.needed()) seeded = root.NJ.seed.apply();
        else upgraded = root.NJ.seed.upgrade();
      } catch (err) {
        console.error("Не удалось заполнить расписание", err);
      }
    }
    store.generateAllSeries();

    window.addEventListener("hashchange", render);

    // Тема статус-бара на iOS
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", "#f6f5fa");

    if (!location.hash) location.replace("#/home");
    render();

    if (seeded && seeded.childrenTotal) {
      const n = seeded.childrenTotal;
      U.toast(`Расписание загружено: ${n} ${D.plural(n, ["ребёнок", "ребёнка", "детей"])}, ${seeded.sessionsPerWeek} занятий в неделю`);
    } else if (upgraded && upgraded.created) {
      U.toast(`Расписание продлено с ${D.formatDateShort(upgraded.startDate)}: добавлено ${upgraded.created} ${D.plural(upgraded.created, ["занятие", "занятия", "занятий"])}`);
    }
  }

  root.NJ.app = app;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
