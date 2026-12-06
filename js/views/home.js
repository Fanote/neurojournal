/* ─────────────────────────────────────────────
   НейроЖурнал — главная панель
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;
  const F = root.NJ.forms;

  const V = {};

  V.render = () => {
    const today = D.todayISO();
    const todaySessions = store.sessionsForDay(today).sort((a, b) => a.start.localeCompare(b.start));
    const todayPlanned = todaySessions.filter((s) => s.status === "planned");
    const todayDone = todaySessions.filter((s) => s.charged).length;

    const sessions = store.listSessions({});
    const doneAll = sessions.filter((s) => s.status === "done").length;
    const remaining = sessions.filter((s) => s.status === "planned" && s.date >= today).length;

    const monthStart = D.startOfMonth(today);
    const monthEnd = D.endOfMonth(today);
    const monthSessions = sessions.filter((s) => s.date >= monthStart && s.date <= monthEnd);
    const monthEarned = D.sum(monthSessions.filter((s) => s.charged), (s) => s.earnings);
    const monthDone = monthSessions.filter((s) => s.status === "done").length;

    const children = store.listChildren();
    const activeSubs = children.filter((c) => {
      const sub = store.currentSubscription(c.id, today);
      return sub && store.remainingFor(sub) > 0;
    }).length;

    const monthCancels = monthSessions.filter((s) => String(s.status).startsWith("cancelled") || s.status === "no_show").length;
    const monthMoves = D.sum(monthSessions, (s) => (s.moves ? s.moves.length : 0));

    const upcoming = sessions
      .filter((s) => s.status === "planned" && (s.date > today || (s.date === today && D.timeToMin(s.start) >= D.timeToMin(D.nowTime()) - 30)))
      .slice(0, 6);

    const lowSubs = children
      .map((c) => ({ child: c, sub: store.currentSubscription(c.id, today) }))
      .filter((x) => x.sub && store.remainingFor(x.sub) <= 2)
      .slice(0, 4);

    // Остаток занятий по всем действующим абонементам
    const lessonsLeft = D.sum(
      store.listSubscriptions().filter((s) => !s.closed && store.remainingFor(s) > 0),
      (s) => store.remainingFor(s),
    );

    const statCard = (label, value, foot, accent) => `
      <div class="stat ${accent ? "stat--accent" : ""}">
        <span class="stat__label">${label}</span>
        <span class="stat__value">${value}</span>
        ${foot ? `<span class="stat__foot">${foot}</span>` : ""}
      </div>`;

    const agendaRow = (s) => {
      const person = store.getChild(s.childId);
      const meta = D.displayStatus(s);
      return `
        <button type="button" class="agenda__row" data-session="${s.id}">
          <span class="agenda__time">${U.esc(s.start)}<span class="muted tiny"> – ${U.esc(s.end)}</span></span>
          ${person ? U.avatar(person, 32) : ""}
          <span class="grow" style="min-width:0">
            <span class="agenda__name">${U.esc(store.childName(person))}</span>
            <span class="agenda__sub">${s.note ? U.esc(s.note.slice(0, 48)) : "&nbsp;"}</span>
          </span>
          <span class="badge badge--${meta.tone}">${U.esc(meta.short)}</span>
        </button>`;
    };

    const html = `
      <div class="stack">
        <div class="card card--pad-lg" style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center">
          <div>
            <div class="muted small">${U.esc(D.formatDateWithWeekday(today))}</div>
            <div style="font-size:22px;font-weight:650;letter-spacing:-0.02em;margin-top:2px">
              ${todaySessions.length ? `Сегодня ${todaySessions.length} ${D.plural(todaySessions.length, ["занятие", "занятия", "занятий"])}` : "Сегодня занятий нет"}
            </div>
            <div class="muted small" style="margin-top:2px">
              ${todayDone ? `Проведено: ${todayDone}` : "Можно добавить занятие или отдохнуть"}
              ${todayPlanned.length ? ` · в плане: ${todayPlanned.length}` : ""}
            </div>
          </div>
          <div class="row" style="gap:8px">
            <button type="button" class="btn btn--primary" data-act="add-session">${U.icon("plus", 16)}Занятие</button>
            <button type="button" class="btn btn--soft" data-act="calendar">${U.icon("calendar", 16)}Календарь</button>
          </div>        </div>

        <div class="stat-grid">
          ${statCard("Занятий сегодня", todaySessions.length, todayPlanned.length ? `${todayPlanned.length} в плане` : "все отмечены")}
          ${statCard("Проведено всего", doneAll, `за месяц: ${monthDone}`)}
          ${statCard("Осталось занятий", lessonsLeft, "по действующим абонементам")}          ${statCard("Дети с абонементом", activeSubs, `всего детей: ${children.length}`)}
        </div>

        <div class="stat-grid">
          ${statCard("Заработок за месяц", D.money(monthEarned), `${D.MONTHS_NOM[D.fromISO(today).getMonth()]}`, true)}
          ${statCard("Отмен за месяц", monthCancels, "включая неявки")}
          ${statCard("Переносов за месяц", monthMoves, "занятие не списывается")}
          ${statCard("Активных абонементов", store.listSubscriptions().filter((s) => !s.closed && store.remainingFor(s) > 0).length, "по всем детям")}
        </div>

        <div class="card">
          <div class="card__head">
            <span class="card__title">Быстрые действия</span>
          </div>
          <div class="row quick-actions" style="gap:8px">
            <button type="button" class="btn btn--soft" data-act="add-child">${U.icon("users", 16)}Добавить ребёнка</button>
            <button type="button" class="btn btn--soft" data-act="add-session">${U.icon("plus", 16)}Добавить занятие</button>
            <button type="button" class="btn btn--soft" data-act="calendar">${U.icon("calendar", 16)}Открыть календарь</button>
            <button type="button" class="btn btn--soft" data-act="add-sub">${U.icon("card", 16)}Оформить абонемент</button>
          </div>
        </div>

        <div class="card">
          <div class="card__head">
            <span class="card__title">Расписание на сегодня</span>
            <a class="card__link" href="#/calendar?date=${today}&view=day">Весь день →</a>
          </div>
          ${
            todaySessions.length
              ? `<div class="agenda">${todaySessions.map(agendaRow).join("")}</div>`
              : U.empty("На сегодня занятий нет", "Самое время спланировать неделю", `<button type="button" class="btn btn--soft" data-act="add-session">${U.icon("plus", 16)}Добавить занятие</button>`)
          }
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card__head">
              <span class="card__title">Ближайшие занятия</span>
              <a class="card__link" href="#/journal">Журнал →</a>
            </div>
            ${
              upcoming.length
                ? `<div class="stack" style="gap:8px">
                    ${upcoming
                      .map((s) => {
                        const person = store.getChild(s.childId);
                        return `<button type="button" class="list-item" data-session="${s.id}" style="width:100%;text-align:left">
                          <span class="list-item__main">
                            <span class="list-item__title">${U.esc(store.childName(person))}</span>
                            <span class="list-item__sub">${U.esc(D.humanDate(s.date))} · ${U.esc(s.start)}–${U.esc(s.end)}</span>
                          </span>
                          ${s.moves && s.moves.length ? `<span class="badge badge--violet">перенос</span>` : ""}
                        </button>`;
                      })
                      .join("")}
                  </div>`
                : U.empty("Пока ничего не запланировано", "Добавьте занятие или настройте регулярное расписание")
            }
          </div>

          <div class="card">
            <div class="card__head">
              <span class="card__title">Абонементы на исходе</span>
              <a class="card__link" href="#/subscriptions">Все →</a>
            </div>
            ${
              lowSubs.length
                ? `<div class="stack" style="gap:8px">
                    ${lowSubs
                      .map(({ child, sub }) => {
                        const left = store.remainingFor(sub);
                        return `<div class="list-item">
                          ${U.avatar(child, 34)}
                          <span class="list-item__main">
                            <span class="list-item__title">${U.esc(store.childName(child))}</span>
                            <span class="list-item__sub">${left <= 0 ? "абонемент закончился" : `осталось ${D.lessons(left)}`}</span>
                          </span>
                          <button type="button" class="btn btn--soft btn--sm" data-renew="${child.id}">Продлить</button>
                        </div>`;
                      })
                      .join("")}
                  </div>`
                : U.empty("Всё в порядке", "Ни у кого из детей не заканчивается абонемент")
            }
          </div>
        </div>
      </div>`;

    return {
      title: "Главная",
      subtitle: "Сводка по практике и расписание на сегодня",
      actions: [
        { label: "Новое занятие", icon: "plus", variant: "primary", onClick: () => F.sessionForm({ defaults: { date: today } }) },
      ],
      html,
      mount(el) {
        el.addEventListener("click", (event) => {
          const sessionBtn = event.target.closest("[data-session]");
          if (sessionBtn) {
            F.sessionCard(sessionBtn.dataset.session);
            return;
          }
          const renew = event.target.closest("[data-renew]");
          if (renew) {
            F.subscriptionForm({ childId: renew.dataset.renew });
            return;
          }
          const act = event.target.closest("[data-act]");
          if (!act) return;
          const map = {
            "add-child": () => F.childForm(),
            "add-session": () => F.sessionForm({ defaults: { date: today } }),
            calendar: () => root.NJ.app.go(`calendar?date=${today}&view=day`),
            "add-sub": () => F.subscriptionForm({}),
          };
          const fn = map[act.dataset.act];
          if (fn) fn();
        });
      },
    };
  };

  root.NJ.views = root.NJ.views || {};
  root.NJ.views.home = V;
})(typeof window !== "undefined" ? window : globalThis);
