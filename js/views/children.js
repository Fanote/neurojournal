/* ─────────────────────────────────────────────
   НейроЖурнал — дети: список и карточка ребёнка
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;
  const F = root.NJ.forms;

  /* ── Список детей ──────────────────────────── */

  const list = {};

  list.render = (ctx) => {
    const q = (ctx.params.get("q") || "").toLowerCase().trim();
    const showArchived = ctx.params.get("archived") === "1";
    const children = store.listChildren({ includeArchived: showArchived }).filter((c) => {
      if (!q) return true;
      return `${store.childName(c)} ${c.parentName} ${c.parentPhone} ${c.notes}`.toLowerCase().includes(q);
    });

    const today = D.todayISO();

    const cards = children
      .map((c) => {
        const sub = store.currentSubscription(c.id, today);
        const left = sub ? store.remainingFor(sub) : null;
        const sessions = store.listSessions({ childId: c.id });
        const done = sessions.filter((s) => s.status === "done").length;
        const upcoming = sessions.find((s) => s.status === "planned" && s.date >= today);

        const tone = left === null ? "grey" : left <= 0 ? "red" : left <= 2 ? "amber" : "green";
        const leftLabel = left === null ? "без абонемента" : left <= 0 ? "абонемент закончился" : `осталось ${D.lessons(left)}`;

        return `
          <a class="list-item" href="#/child/${c.id}" style="align-items:flex-start;padding:14px">
            ${U.avatar(c, 44)}
            <span class="list-item__main">
              <span class="list-item__title">${U.esc(store.childName(c))}${c.archived ? ' <span class="badge badge--plain">архив</span>' : ""}</span>
              <span class="list-item__sub">${c.birthDate ? U.esc(D.ageLabel(c.birthDate)) + " · " : ""}${U.esc(c.parentName || "родитель не указан")}</span>
              <span class="list-item__sub">${upcoming ? `Ближайшее: ${U.esc(D.humanDate(upcoming.date))}, ${U.esc(upcoming.start)}` : `Проведено занятий: ${done}`}</span>
            </span>
            <span class="list-item__side">
              <span class="badge badge--${tone}">${U.esc(leftLabel)}</span>
              ${sub ? `<span class="tiny muted">${D.lessons(sub.size)} · ${D.money(D.subPerLesson(sub))}/зан.</span>` : ""}
            </span>
          </a>`;
      })
      .join("");

    const html = `
      <div class="toolbar">
        <div class="search">
          ${U.icon("search", 16)}
          <input class="input" type="search" data-search value="${U.esc(ctx.params.get("q") || "")}" placeholder="Поиск по имени, родителю, телефону" />
        </div>
        <button type="button" class="btn btn--soft btn--sm ${showArchived ? "is-active" : ""}" data-archived>
          ${showArchived ? "Скрыть архив" : "Показать архив"}
        </button>
      </div>
      ${
        children.length
          ? `<div class="list">${cards}</div>`
          : U.empty(
              showArchived ? "Список пуст" : "Пока нет детей",
              "Добавьте первого ребёнка — и сможете планировать занятия и абонементы",
              `<button type="button" class="btn btn--primary" data-add>${U.icon("plus", 16)}Добавить ребёнка</button>`,
            )
      }`;

    return {
      title: "Дети",
      subtitle: `${store.listChildren().length} ${D.plural(store.listChildren().length, ["ребёнок", "ребёнка", "детей"])} в практике`,
      actions: [{ label: "Добавить ребёнка", icon: "plus", variant: "primary", onClick: () => F.childForm() }],
      html,
      mount(el) {
        const search = el.querySelector("[data-search]");
        let timer = null;
        search.addEventListener("input", () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            const value = search.value.trim();
            root.NJ.app.go(`children?${value ? `q=${encodeURIComponent(value)}` : ""}${showArchived ? `${value ? "&" : ""}archived=1` : ""}`);
          }, 320);
        });

        el.addEventListener("click", (event) => {
          if (event.target.closest("[data-add]")) F.childForm();
          if (event.target.closest("[data-archived]")) {
            const next = !showArchived;
            const params = new URLSearchParams();
            if (q) params.set("q", q);
            if (next) params.set("archived", "1");
            root.NJ.app.go(`children${params.toString() ? `?${params}` : ""}`);
          }
        });
      },
    };
  };

  /* ── Карточка ребёнка ──────────────────────── */

  const card = {};

  card.render = (ctx) => {
    const person = store.getChild(ctx.id);
    if (!person) {
      return { title: "Ребёнок не найден", html: U.empty("Карточка не найдена", "Возможно, запись была удалена") };
    }

    const today = D.todayISO();
    const allSessions = store.listSessions({ childId: person.id });
    const desc = (a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start);
    const asc = (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start);
    // Сначала прошедшие (свежие сверху), затем будущие по возрастанию
    const sessions = [...allSessions.filter((s) => s.date <= today).sort(desc), ...allSessions.filter((s) => s.date > today).sort(asc)];
    const done = sessions.filter((s) => s.status === "done");
    const charged = sessions.filter((s) => s.charged);
    const earnedTotal = D.sum(charged, (s) => s.earnings);
    const movesTotal = D.sum(sessions, (s) => (s.moves ? s.moves.length : 0));
    const subs = store.listSubscriptions({ childId: person.id });
    const current = store.currentSubscription(person.id, today);
    const series = store.listSeries(person.id);

    const left = current ? store.remainingFor(current) : null;
    const progressPct = current ? D.clamp((left / current.size) * 100, 0, 100) : 0;
    const progressClass = left === null ? "" : left <= 0 ? "progress--empty" : left <= 2 ? "progress--warn" : "";

    const historyRows = sessions
      .slice(0, 40)
      .map((s) => {
        const meta = D.displayStatus(s);
        return `<tr data-session="${s.id}">
          <td class="nowrap">${D.formatDateNumeric(s.date)}</td>
          <td class="nowrap">${U.esc(s.start)}–${U.esc(s.end)}</td>
          <td><span class="badge badge--${meta.tone}">${U.esc(meta.short)}</span></td>
          <td>${s.charged ? "да" : "—"}</td>
          <td class="num">${s.charged ? D.money(s.earnings) : "—"}</td>
          <td class="muted">${U.esc(s.note || "")}${s.moves && s.moves.length ? ` <span class="badge badge--violet">перенос</span>` : ""}</td>
        </tr>`;
      })
      .join("");

    const subsHtml = subs.length
      ? subs
          .map((sub) => {
            const used = store.usageFor(sub);
            const remaining = store.remainingFor(sub);
            const pct = D.clamp((remaining / sub.size) * 100, 0, 100);
            return `<div class="sub-card ${current && current.id === sub.id ? "sub-card--current" : ""}">
              <div class="row row--between">
                <div>
                  <div style="font-weight:600">${D.lessons(sub.size)} · ${D.money(sub.price)}</div>
                  <div class="muted tiny">куплен ${D.formatDateNumeric(sub.purchaseDate)} · ${D.money(D.subPerLesson(sub))} за занятие</div>
                </div>
                <span class="badge badge--${remaining <= 0 ? "red" : remaining <= 2 ? "amber" : "green"}">
                  ${remaining < 0 ? `сверх ${Math.abs(remaining)}` : remaining === 0 ? "закончился" : `осталось ${remaining}`}
                </span>
              </div>
              <div class="progress ${remaining <= 0 ? "progress--empty" : remaining <= 2 ? "progress--warn" : ""}">
                <div class="progress__bar" style="width:${pct}%"></div>
              </div>
              <div class="row row--between tiny muted">
                <span>использовано ${used} из ${sub.size}${remaining < 0 ? ` · ${Math.abs(remaining)} сверх` : ""}</span>
                <span>${sub.comment ? U.esc(sub.comment) : ""}</span>
              </div>
            </div>`;
          })
          .join("")
      : U.empty("Абонементов нет", "Оформите первый абонемент", `<button type="button" class="btn btn--soft btn--sm" data-new-sub>${U.icon("card", 15)}Оформить</button>`);

    const seriesHtml = series.length
      ? series
          .map((s) => {
            const days = s.weekdays.map((wd) => D.WEEKDAYS_SHORT[wd - 1]).join(", ");
            return `<div class="list-item">
              <span class="list-item__main">
                <span class="list-item__title">${U.esc(days)} в ${U.esc(s.start)}</span>
                <span class="list-item__sub">с ${D.formatDateNumeric(s.startDate)}${s.endDate ? ` до ${D.formatDateNumeric(s.endDate)}` : " без окончания"}</span>
              </span>
              <button type="button" class="icon-btn" data-del-series="${s.id}" aria-label="Удалить расписание">${U.icon("trash", 16)}</button>
            </div>`;
          })
          .join("")
      : `<p class="muted small">Регулярного расписания нет.</p>`;

    const html = `
      <div class="stack">
        <a class="card__link" href="#/children" style="align-self:flex-start">← Все дети</a>

        <div class="card card--pad-lg">
          <div class="child-hero">
            ${U.avatar(person, 62)}
            <div class="child-hero__main">
              <div class="child-hero__name">${U.esc(store.childName(person))}</div>
              <div class="child-hero__meta">
                ${person.birthDate ? `${D.ageLabel(person.birthDate)} · ` : ""}${person.parentName ? U.esc(person.parentName) : "родитель не указан"}
                ${person.parentPhone ? ` · <a href="tel:${U.esc(person.parentPhone)}">${U.esc(person.parentPhone)}</a>` : ""}
              </div>
            </div>
            <div class="row" style="gap:8px">
              <button type="button" class="btn btn--soft btn--sm" data-edit>${U.icon("edit", 15)}Изменить</button>
              <button type="button" class="btn btn--primary btn--sm" data-new-session>${U.icon("plus", 15)}Занятие</button>
            </div>
          </div>

          <hr class="hr" style="margin:16px 0" />

          <div class="kv">
            <div class="kv__item"><div class="kv__label">Стоимость занятия</div><div class="kv__value">${D.money(person.price || store.settings().defaultPrice)}</div></div>
            <div class="kv__item"><div class="kv__label">Начало занятий</div><div class="kv__value">${person.startDate ? D.formatDateNumeric(person.startDate) : "—"}</div></div>
            <div class="kv__item"><div class="kv__label">Проведено занятий</div><div class="kv__value">${done.length}</div></div>
            <div class="kv__item"><div class="kv__label">Заработано по ребёнку</div><div class="kv__value">${D.money(earnedTotal)}</div></div>
            <div class="kv__item"><div class="kv__label">Переносов</div><div class="kv__value">${movesTotal}</div></div>
            <div class="kv__item"><div class="kv__label">Абонементов оформлено</div><div class="kv__value">${subs.length}</div></div>
          </div>

          ${person.notes ? `<div class="banner" style="margin-top:14px">${U.icon("info", 18)}<div>${U.esc(person.notes)}</div></div>` : ""}
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card__head">
              <span class="card__title">Текущий абонемент</span>
              <button type="button" class="card__link" data-new-sub>Оформить →</button>
            </div>
            ${
              current
                ? `<div class="stack" style="gap:6px">
                    <div class="row row--between">
                      <span style="font-size:26px;font-weight:650;letter-spacing:-0.02em">${Math.max(0, left)}</span>
                      <span class="muted small">из ${current.size} занятий</span>
                    </div>
                    <div class="progress ${progressClass}"><div class="progress__bar" style="width:${progressPct}%"></div></div>
                    <div class="tiny muted">${D.money(current.price)} · действует с ${D.formatDateNumeric(current.startDate)}</div>
                    ${left <= 0 ? `<div class="banner banner--danger">${U.icon("alert", 18)}<div>Абонемент закончился — оформите новый. Занятия можно проводить и без него, они зачтутся как «сверх абонемента».</div></div>` : left <= 2 ? `<div class="banner banner--warn">${U.icon("alert", 18)}<div>Осталось ${D.lessons(left)} — предупредите родителя о продлении.</div></div>` : ""}
                  </div>`
                : `<div class="stack" style="gap:8px">
                    <p class="muted small">Действующего абонемента нет.</p>
                    ${subs.length ? `<p class="tiny muted">Последний: ${D.lessons(subs[0].size)} от ${D.formatDateNumeric(subs[0].purchaseDate)}</p>` : ""}
                    <button type="button" class="btn btn--soft btn--sm" data-new-sub>${U.icon("card", 15)}Оформить абонемент</button>
                  </div>`
            }
          </div>

          <div class="card">
            <div class="card__head">
              <span class="card__title">Регулярное расписание</span>
              <button type="button" class="card__link" data-new-series>Добавить →</button>
            </div>
            ${seriesHtml}
          </div>
        </div>

        <div class="card">
          <div class="card__head">
            <span class="card__title">История абонементов</span>
          </div>
          <div class="stack" style="gap:8px">${subsHtml}</div>
        </div>

        <div class="card">
          <div class="card__head">
            <span class="card__title">История занятий</span>
            <span class="muted tiny">${sessions.length} ${D.plural(sessions.length, ["запись", "записи", "записей"])}</span>
          </div>
          ${
            sessions.length
              ? `<div class="table-wrap">
                  <table class="table">
                    <thead><tr><th>Дата</th><th>Время</th><th>Статус</th><th>Списано</th><th class="num">Заработок</th><th>Комментарий</th></tr></thead>
                    <tbody>${historyRows}</tbody>
                  </table>
                </div>
                <div class="list" style="margin-top:0">
                  ${sessions
                    .slice(0, 40)
                    .map((s) => {
                      const meta = D.displayStatus(s);
                      return `<a class="list-item" href="#/journal" data-session="${s.id}">
                        <span class="list-item__main">
                          <span class="list-item__title">${D.formatDateNumeric(s.date)} · ${U.esc(s.start)}</span>
                          <span class="list-item__sub">${s.charged ? `списано · ${D.money(s.earnings)}` : "не списано"}${s.note ? ` · ${U.esc(s.note)}` : ""}</span>
                        </span>
                        <span class="badge badge--${meta.tone}">${U.esc(meta.short)}</span>
                      </a>`;
                    })
                    .join("")}
                </div>`
              : U.empty("Занятий ещё не было", "Добавьте первое занятие", `<button type="button" class="btn btn--soft btn--sm" data-new-session>Добавить</button>`)
          }
        </div>

        <div class="row" style="gap:8px;justify-content:space-between">
          <button type="button" class="btn btn--ghost btn--sm" data-archive>${person.archived ? "Вернуть из архива" : "В архив"}</button>
          <button type="button" class="btn btn--ghost btn--sm btn--danger" data-delete>${U.icon("trash", 15)}Удалить ребёнка</button>
        </div>
      </div>`;

    return {
      title: store.childName(person),
      subtitle: `${person.parentPhone ? person.parentPhone + " · " : ""}${left !== null ? (left <= 0 ? "абонемент закончился" : `осталось ${D.lessons(left)}`) : "без абонемента"}`,
      actions: [
        { label: "Занятие", icon: "plus", variant: "primary", onClick: () => F.sessionForm({ defaults: { childId: person.id } }) },
      ],
      html,
      mount(el) {
        // На мобильных таблица скрыта — показываем список
        const tableWrap = el.querySelector(".table-wrap");
        if (tableWrap) {
          const listBlock = tableWrap.nextElementSibling;
          if (listBlock) {
            if (window.innerWidth <= 920) {
              tableWrap.hidden = true;
              listBlock.hidden = false;
            } else {
              listBlock.hidden = true;
            }
          }
        }

        el.addEventListener("click", async (event) => {
          const sessionRow = event.target.closest("[data-session]");
          if (sessionRow) {
            if (event.target.closest('a[href="#/journal"]')) event.preventDefault();
            F.sessionCard(sessionRow.dataset.session);
            return;
          }
          if (event.target.closest("[data-edit]")) F.childForm(person.id);
          if (event.target.closest("[data-new-session]")) F.sessionForm({ defaults: { childId: person.id } });
          if (event.target.closest("[data-new-sub]")) F.subscriptionForm({ childId: person.id });
          if (event.target.closest("[data-new-series]")) F.sessionForm({ defaults: { childId: person.id, repeat: true } });

          const delSeries = event.target.closest("[data-del-series]");
          if (delSeries) {
            const ok = await U.confirm({
              title: "Удалить регулярное расписание?",
              message: "Уже созданные занятия останутся в календаре — перестанут появляться только новые.",
              confirmLabel: "Удалить расписание",
              tone: "danger",
            });
            if (!ok) return;
            store.removeSeries(delSeries.dataset.delSeries, { deleteFuture: false });
            root.NJ.app.refresh();
            U.toast("Расписание удалено");
          }

          if (event.target.closest("[data-archive]")) {
            store.archiveChild(person.id, !person.archived);
            U.toast(person.archived ? "Возвращён из архива" : "Перенесён в архив");
            root.NJ.app.refresh();
          }

          if (event.target.closest("[data-delete]")) {
            const ok = await U.confirm({
              title: "Удалить ребёнка?",
              message: `Все занятия, абонементы и расписание <strong>${U.esc(store.childName(person))}</strong> будут удалены. Это действие можно отменить сразу после удаления.`,
              confirmLabel: "Удалить всё",
              tone: "danger",
            });
            if (!ok) return;
            const removed = store.removeChild(person.id);
            root.NJ.app.go("children");
            U.toast("Карточка удалена", {
              action: {
                label: "Отменить",
                onClick: () => {
                  store.restoreChild(removed);
                  root.NJ.app.go(`child/${person.id}`);
                },
              },
            });
          }
        });
      },
    };
  };

  root.NJ.views = root.NJ.views || {};
  root.NJ.views.children = list;
  root.NJ.views.child = card;
})(typeof window !== "undefined" ? window : globalThis);
