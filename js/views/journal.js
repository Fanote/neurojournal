/* ─────────────────────────────────────────────
   НейроЖурнал — журнал занятий
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;
  const F = root.NJ.forms;

  const V = {};

  V.render = (ctx) => {
    const params = ctx.params;
    const q = params.get("q") || "";
    const childFilter = params.get("child") || "";
    const statusFilter = params.get("status") || "";
    const allTime = params.get("all") === "1";
    // По умолчанию — последние 60 дней, чтобы в журнале не доминировало будущее
    const defaultFrom = D.addDays(D.todayISO(), -60);
    const from = params.get("from") || (allTime ? "" : defaultFrom);
    const to = params.get("to") || (allTime ? "" : D.todayISO());

    let sessions = store.listSessions({
      from: from || undefined,
      to: to || undefined,
      childId: childFilter || undefined,
      q: q || undefined,
    });
    if (statusFilter === "moved") sessions = sessions.filter((s) => s.moves && s.moves.length);
    else if (statusFilter) sessions = sessions.filter((s) => s.status === statusFilter);

    const charged = sessions.filter((s) => s.charged);
    const earnings = D.sum(charged, (s) => s.earnings);
    const children = store.listChildren();

    const rows = sessions
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start))
      .slice(0, 400)
      .map((s) => {
        const person = store.getChild(s.childId);
        const meta = D.displayStatus(s);
        return `<tr data-session="${s.id}" style="cursor:pointer">
          <td class="nowrap">${D.formatDateNumeric(s.date)}</td>
          <td class="nowrap">${U.esc(s.start)}–${U.esc(s.end)}</td>
          <td>${U.esc(store.childName(person))}</td>
          <td><span class="badge badge--${meta.tone}">${U.esc(meta.short)}</span></td>
          <td>${s.charged ? "да" : "—"}</td>
          <td class="num">${s.charged ? D.money(s.earnings) : "—"}</td>
          <td class="muted">${U.esc(s.note || "")}</td>
        </tr>`;
      })
      .join("");

    const mobileRows = sessions
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start))
      .slice(0, 400)
      .map((s) => {
        const person = store.getChild(s.childId);
        const meta = D.displayStatus(s);
        return `<button type="button" class="list-item" data-session="${s.id}" style="width:100%;text-align:left">
          <span class="list-item__main">
            <span class="list-item__title">${U.esc(store.childName(person))}</span>
            <span class="list-item__sub">${D.formatDateNumeric(s.date)} · ${U.esc(s.start)}${s.charged ? ` · ${D.money(s.earnings)}` : ""}</span>
          </span>
          <span class="badge badge--${meta.tone}">${U.esc(meta.short)}</span>
        </button>`;
      })
      .join("");

    const html = `
      <div class="toolbar">
        <div class="search">
          ${U.icon("search", 16)}
          <input class="input" type="search" data-q value="${U.esc(q)}" placeholder="Поиск по имени ребёнка и комментарию" />
        </div>
        <select class="select" data-child>
          <option value="">Все дети</option>
          ${children.map((c) => `<option value="${c.id}" ${c.id === childFilter ? "selected" : ""}>${U.esc(store.childName(c))}</option>`).join("")}
        </select>
        <select class="select" data-status>
          <option value="">Все статусы</option>
          ${Object.values(D.STATUS)
            .map((s) => `<option value="${s.id}" ${s.id === statusFilter ? "selected" : ""}>${U.esc(s.label)}</option>`)
            .join("")}
          <option value="moved" ${statusFilter === "moved" ? "selected" : ""}>С переносом</option>
        </select>
        <input class="input" type="date" data-from value="${from}" style="width:auto" title="С даты" />
        <input class="input" type="date" data-to value="${to}" style="width:auto" title="По дату" />
        <button type="button" class="btn btn--ghost btn--sm" data-reset>${allTime ? "Сбросить" : "Всё время"}</button>
      </div>

      <div class="row" style="gap:16px;margin-bottom:12px;flex-wrap:wrap">
        <span class="muted small">Записей: <strong style="color:var(--ink)">${sessions.length}</strong></span>
        <span class="muted small">Списано: <strong style="color:var(--ink)">${charged.length}</strong></span>
        <span class="muted small">Заработок: <strong style="color:var(--ink)">${D.money(earnings)}</strong></span>
        ${!allTime && !params.get("from") ? `<span class="muted tiny">показаны последние 60 дней</span>` : ""}
      </div>

      ${
        sessions.length
          ? `<div class="table-wrap"><table class="table">
              <thead><tr><th>Дата</th><th>Время</th><th>Ребёнок</th><th>Статус</th><th>Списание</th><th class="num">Заработок</th><th>Комментарий</th></tr></thead>
              <tbody>${rows}</tbody>
            </table></div>
            <div class="list">${mobileRows}</div>`
          : U.empty("Ничего не найдено", "Измените фильтры или добавьте занятие")
      }`;

    return {
      title: "Журнал занятий",
      subtitle: "Все занятия с историей списаний и переносов",
      actions: [{ label: "Новое занятие", icon: "plus", variant: "primary", onClick: () => F.sessionForm({}) }],
      html,
      mount(el) {
        const table = el.querySelector(".table-wrap");
        const mobile = el.querySelector(".list");
        if (mobile) mobile.hidden = window.innerWidth > 920;
        if (table) table.hidden = window.innerWidth <= 920;

        const apply = (patch) => {
          const next = new URLSearchParams({
            q,
            child: childFilter,
            status: statusFilter,
            from,
            to,
            all: allTime ? "1" : "",
          });
          Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
          [...next.keys()].forEach((k) => {
            if (!next.get(k)) next.delete(k);
          });
          root.NJ.app.go(`journal${next.toString() ? `?${next}` : ""}`);
        };

        el.querySelector("[data-q]").addEventListener("input", (event) => {
          clearTimeout(el.__timer);
          el.__timer = setTimeout(() => apply({ q: event.target.value.trim() }), 350);
        });
        el.querySelector("[data-child]").addEventListener("change", (e) => apply({ child: e.target.value, ...(statusFilter === "moved" ? { status: "" } : {}) }));
        el.querySelector("[data-status]").addEventListener("change", (e) => apply({ status: e.target.value }));
        el.querySelector("[data-from]").addEventListener("change", (e) => apply({ from: e.target.value }));
        el.querySelector("[data-to]").addEventListener("change", (e) => apply({ to: e.target.value }));
        el.querySelector("[data-reset]").addEventListener("click", () => root.NJ.app.go(allTime ? "journal" : "journal?all=1"));

        el.addEventListener("click", (event) => {
          const row = event.target.closest("[data-session]");
          if (row) F.sessionCard(row.dataset.session);
        });
      },
    };
  };

  root.NJ.views = root.NJ.views || {};
  root.NJ.views.journal = V;
})(typeof window !== "undefined" ? window : globalThis);
