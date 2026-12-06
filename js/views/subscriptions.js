/* ─────────────────────────────────────────────
   НейроЖурнал — абонементы
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;
  const F = root.NJ.forms;

  const V = {};

  V.render = (ctx) => {
    const filter = ctx.params.get("filter") || "active";
    const today = D.todayISO();
    const all = store.listSubscriptions();

    const withMeta = all.map((sub) => {
      const child = store.getChild(sub.childId);
      const used = store.usageFor(sub);
      const remaining = store.remainingFor(sub);
      return { sub, child, used, remaining };
    });

    const filtered = withMeta.filter(({ sub, remaining }) => {
      if (filter === "active") return remaining > 0 && !sub.closed;
      if (filter === "finished") return remaining <= 0 || sub.closed;
      return true;
    });

    const monthStart = D.startOfMonth(today);
    const monthEnd = D.endOfMonth(today);
    const soldThisMonth = withMeta.filter(({ sub }) => sub.purchaseDate >= monthStart && sub.purchaseDate <= monthEnd);

    const totalRemaining = D.sum(
      withMeta.filter(({ remaining }) => remaining > 0),
      (x) => x.remaining,
    );

    const rows = filtered
      .map(({ sub, child, used, remaining }) => {
        const pct = D.clamp((remaining / sub.size) * 100, 0, 100);
        const tone = remaining <= 0 ? "red" : remaining <= 2 ? "amber" : "green";
        return `<div class="card card--flat" data-sub-row>
          <div class="row" style="align-items:flex-start;gap:12px;flex-wrap:nowrap">
            ${child ? U.avatar(child, 40) : ""}
            <div class="grow" style="min-width:0">
              <div class="row row--between" style="gap:8px">
                <a href="#/child/${sub.childId}" style="font-weight:600;text-decoration:none;color:inherit">${U.esc(store.childName(child))}</a>
                <span class="badge badge--${tone}">${remaining <= 0 ? "закончился" : `осталось ${remaining}`}</span>
              </div>
              <div class="muted tiny" style="margin:2px 0 8px">
                ${D.lessons(sub.size)} · ${D.money(sub.price)} · ${D.money(D.subPerLesson(sub))} за занятие · куплен ${D.formatDateNumeric(sub.purchaseDate)}
              </div>
              <div class="progress ${remaining <= 0 ? "progress--empty" : remaining <= 2 ? "progress--warn" : ""}">
                <div class="progress__bar" style="width:${pct}%"></div>
              </div>
              <div class="row row--between" style="margin-top:6px">
                <span class="tiny muted">использовано ${used} из ${sub.size}</span>
                <span class="row" style="gap:6px">
                  <button type="button" class="btn btn--ghost btn--sm" data-edit-sub="${sub.id}">Изменить</button>
                  <button type="button" class="btn btn--soft btn--sm" data-renew="${sub.childId}">Продлить</button>
                </span>
              </div>
              ${sub.comment ? `<div class="tiny muted" style="margin-top:4px">${U.esc(sub.comment)}</div>` : ""}
            </div>
          </div>
        </div>`;
      })
      .join("");

    const html = `
      <div class="stat-grid" style="margin-bottom:16px">
        <div class="stat"><span class="stat__label">Активных абонементов</span><span class="stat__value">${withMeta.filter(({ sub, remaining }) => remaining > 0 && !sub.closed).length}</span></div>
        <div class="stat"><span class="stat__label">Осталось занятий</span><span class="stat__value">${totalRemaining}</span></div>
        <div class="stat"><span class="stat__label">Продано за месяц</span><span class="stat__value">${soldThisMonth.length}</span><span class="stat__foot">${D.money(D.sum(soldThisMonth, (x) => x.sub.price))}</span></div>
        <div class="stat stat--accent"><span class="stat__label">Всего оформлено</span><span class="stat__value">${all.length}</span></div>
      </div>

      <div class="toolbar">
        <div class="segmented" data-filter>
          <button type="button" data-f="active" class="${filter === "active" ? "is-active" : ""}">Действующие</button>
          <button type="button" data-f="finished" class="${filter === "finished" ? "is-active" : ""}">Завершённые</button>
          <button type="button" data-f="all" class="${filter === "all" ? "is-active" : ""}">Все</button>
        </div>
        <div class="grow"></div>
        <button type="button" class="btn btn--primary btn--sm" data-new>${U.icon("plus", 15)}Новый абонемент</button>
      </div>

      ${
        filtered.length
          ? `<div class="stack" style="gap:10px">${rows}</div>`
          : U.empty(
              "Абонементов нет",
              "Оформите абонемент на 4, 8 или 12 занятий — остаток будет уменьшаться автоматически",
              `<button type="button" class="btn btn--primary" data-new>${U.icon("plus", 16)}Оформить абонемент</button>`,
            )
      }`;

    return {
      title: "Абонементы",
      subtitle: "Продажи, остатки и продления",
      actions: [{ label: "Новый абонемент", icon: "plus", variant: "primary", onClick: () => F.subscriptionForm({}) }],
      html,
      mount(el) {
        el.addEventListener("click", (event) => {
          const filterBtn = event.target.closest("[data-f]");
          if (filterBtn) {
            root.NJ.app.go(`subscriptions?filter=${filterBtn.dataset.f}`);
            return;
          }
          if (event.target.closest("[data-new]")) {
            F.subscriptionForm({});
            return;
          }
          const edit = event.target.closest("[data-edit-sub]");
          if (edit) {
            F.subscriptionForm({ id: edit.dataset.editSub });
            return;
          }
          const renew = event.target.closest("[data-renew]");
          if (renew) F.subscriptionForm({ childId: renew.dataset.renew });
        });
      },
    };
  };

  root.NJ.views = root.NJ.views || {};
  root.NJ.views.subscriptions = V;
})(typeof window !== "undefined" ? window : globalThis);
