/* ─────────────────────────────────────────────
   НейроЖурнал — календарь: день / неделя / месяц
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;
  const F = root.NJ.forms;

  const V = {};

  const HOUR_H = () => (window.innerWidth < 640 ? 48 : 56);

  const startHour = () => Number(store.settings().workdayStart) || 8;
  const endHour = () => Number(store.settings().workdayEnd) || 21;

  const roundTo = (minutes, step) => Math.round(minutes / step) * step;

  /* ── Свободные окна ────────────────────────── */

  const workTemplate = () => {
    const data = root.NJ.scheduleWeek || {};
    return {
      times: data.slotTimes || [],
      minutes: data.lessonMinutes || 40,
      workdays: [1, 2, 3, 4, 5],
    };
  };

  const freeSlotsFor = (iso) => D.freeSlots(iso, store.sessionsForDay(iso), workTemplate());

  function freeBlock(iso, slot, hourH) {
    const top = ((D.timeToMin(slot.start) - startHour() * 60) / 60) * hourH;
    const height = Math.max(22, (D.durationBetween(slot.start, slot.end) / 60) * hourH - 2);
    return `<button type="button" class="session-block session-block--free"
      style="top:${Math.round(top)}px;height:${Math.round(height)}px"
      data-free-date="${iso}" data-free-start="${slot.start}"
      title="Свободно · ${slot.start}–${slot.end}">
      ${height > 22 ? `<span class="session-block__time">${U.esc(slot.start)}</span>` : ""}
      ${height > 30 ? `<span class="session-block__name">Свободно</span>` : ""}
    </button>`;
  }

  /* ── Заголовок периода ─────────────────────── */

  function periodTitle(view, iso) {
    if (view === "month") return D.monthTitle(iso);
    if (view === "day") return D.formatDateWithWeekday(iso);
    const days = D.weekDays(iso);
    const first = days[0];
    const last = days[6];
    const m1 = D.fromISO(first).getMonth();
    const m2 = D.fromISO(last).getMonth();
    if (m1 === m2) return `${D.fromISO(first).getDate()}–${D.fromISO(last).getDate()} ${D.MONTHS[m2]}`;
    return `${D.formatDateShort(first)} – ${D.formatDateShort(last)}`;
  }

  function shift(view, iso, dir) {
    if (view === "day") return D.addDays(iso, dir);
    if (view === "week") return D.addDays(iso, dir * 7);
    return D.addMonths(iso, dir);
  }

  /* ── Блок занятия ──────────────────────────── */

  function sessionBlock(session, hourH) {
    const meta = D.displayStatus(session);
    const person = store.getChild(session.childId);
    const top = ((D.timeToMin(session.start) - startHour() * 60) / 60) * hourH;
    const height = Math.max(26, (D.durationBetween(session.start, session.end) / 60) * hourH - 2);
    const cancelled = String(session.status).startsWith("cancelled") || session.status === "no_show";
    const name = store.childName(person);

    return `<button type="button"
      class="session-block session-block--${meta.tone} ${cancelled ? "session-block--cancelled" : ""}"
      style="top:${Math.round(top)}px;height:${Math.round(height)}px"
      data-session="${session.id}"
      title="${U.esc(name)} · ${session.start}–${session.end} · ${U.esc(meta.label)}">
      <span class="session-block__time">${U.esc(session.start)}${height > 44 ? `–${U.esc(session.end)}` : ""}</span>
      ${height > 30 ? `<span class="session-block__name">${U.esc(name)}</span>` : ""}
      ${height > 58 && session.note ? `<span class="session-block__time">${U.esc(session.note.slice(0, 34))}</span>` : ""}
    </button>`;
  }

  function hourLines(hourH) {
    let html = "";
    for (let h = startHour(); h <= endHour(); h += 1) {
      const top = (h - startHour()) * hourH;
      html += `<div class="cal__hour-line" style="top:${top}px"></div>`;
      if (h < endHour()) {
        html += `<div class="cal__hour-line cal__hour-line--half" style="top:${top + hourH / 2}px"></div>`;
      }
    }
    return html;
  }

  function nowLine(hourH) {
    const now = D.timeToMin(D.nowTime());
    const from = startHour() * 60;
    const to = endHour() * 60;
    if (now < from || now > to) return "";
    return `<div class="cal__now" style="top:${((now - from) / 60) * hourH}px"></div>`;
  }

  /* ── Сетка (день и неделя) ─────────────────── */

  function gridHtml(days, hourH, showFree) {
    const hours = endHour() - startHour();
    const multi = days.length > 1;
    const today = D.todayISO();

    const headCells = days
      .map(
        (iso) => `
        <div class="cal__head-cell ${iso === today ? "is-today" : ""}" data-day-head="${iso}">
          <div class="cal__head-weekday">${D.formatWeekday(iso)}</div>
          <div class="cal__head-num">${D.fromISO(iso).getDate()}</div>
        </div>`,
      )
      .join("");

    const timeCells = Array.from({ length: hours }, (_, i) => {
      return `<div class="cal__time">${String(startHour() + i).padStart(2, "0")}:00</div>`;
    }).join("");

    const cols = days
      .map((iso) => {
        const sessions = store.sessionsForDay(iso);
        const free = showFree ? freeSlotsFor(iso).map((slot) => freeBlock(iso, slot, hourH)).join("") : "";
        return `<div class="cal__col ${iso === today ? "is-today" : ""} ${multi ? "" : "is-clickable"}"
          data-col="${iso}" style="min-height:${hours * hourH}px">
          ${hourLines(hourH)}
          ${iso === today ? nowLine(hourH) : ""}
          ${free}
          ${sessions.map((s) => sessionBlock(s, hourH)).join("")}
        </div>`;
      })
      .join("");

    return `
      <div class="cal__scroll">
        <div class="cal__inner" style="--hour-h:${hourH}px;--hours:${hours}">
          <div class="cal__times">${timeCells}</div>
          <div class="cal__body">
            <div class="cal__head" style="${multi ? "" : "grid-auto-columns:1fr"}">${headCells}</div>
            <div class="cal__cols" style="grid-auto-columns:${multi ? "minmax(120px, 1fr)" : "1fr"}">${cols}</div>
          </div>
        </div>
      </div>`;
  }

  /* ── Месяц ─────────────────────────────────── */

  function monthHtml(iso) {
    const today = D.todayISO();
    const month = D.fromISO(iso).getMonth();
    const weeks = D.monthMatrix(iso);

    const cells = weeks
      .flat()
      .map((day) => {
        const sessions = store.sessionsForDay(day).sort((a, b) => a.start.localeCompare(b.start));
        const outside = D.fromISO(day).getMonth() !== month;
        const items = sessions.slice(0, 3);
        return `<button type="button" class="cal-month__cell ${outside ? "is-outside" : ""} ${day === today ? "is-today" : ""}"
            data-day="${day}">
          <span class="cal-month__num">${D.fromISO(day).getDate()}</span>
          <span class="cal-month__items">
            ${items
              .map((s) => {
                const meta = D.displayStatus(s);
                const person = store.getChild(s.childId);
                return `<span class="cal-month__item" style="background:var(--st-${meta.tone}-bg);color:inherit">${U.esc(s.start)} ${U.esc((store.childName(person) || "").split(" ")[0])}</span>`;
              })
              .join("")}
            ${sessions.length > 3 ? `<span class="cal-month__more">+${sessions.length - 3}</span>` : ""}
          </span>
          <span class="cal-month__dots">
            ${sessions
              .slice(0, 4)
              .map((s) => `<i style="background:var(--st-${D.displayStatus(s).tone})"></i>`)
              .join("")}
            ${sessions.length > 4 ? `<span class="cal-month__more">+${sessions.length - 4}</span>` : ""}
          </span>
        </button>`;
      })
      .join("");

    return `
      <div class="cal-month">
        <div class="cal-month__head">
          ${D.WEEKDAYS_SHORT.map((d) => `<span>${d}</span>`).join("")}
        </div>
        <div class="cal-month__grid">${cells}</div>
      </div>`;
  }

  /* ── Повестка дня ──────────────────────────── */

  function agendaHtml(iso) {
    const sessions = store.sessionsForDay(iso);
    if (!sessions.length) {
      return U.empty("На этот день занятий нет", "Нажмите на свободное место в сетке, чтобы добавить занятие");
    }
    return `<div class="agenda">
      ${sessions
        .map((s) => {
          const person = store.getChild(s.childId);
          const meta = D.displayStatus(s);
          return `<button type="button" class="agenda__row" data-session="${s.id}">
            <span class="agenda__time">${U.esc(s.start)}<span class="muted tiny"> – ${U.esc(s.end)}</span></span>
            ${person ? U.avatar(person, 32) : ""}
            <span class="grow" style="min-width:0">
              <span class="agenda__name">${U.esc(store.childName(person))}</span>
              <span class="agenda__sub">${s.charged ? `списано · ${D.money(s.earnings)}` : meta.label}${s.moves && s.moves.length ? ` · перенос ${s.moves.length}` : ""}</span>
            </span>
            <span class="badge badge--${meta.tone}">${U.esc(meta.short)}</span>
          </button>`;
        })
        .join("")}
    </div>`;
  }

  function freeListHtml(iso) {
    const slots = freeSlotsFor(iso);
    if (!slots.length) return "";
    return `<div class="card" style="margin-top:12px">
      <div class="card__head">
        <span class="card__title">Свободные окна</span>
        <span class="muted tiny">${slots.length} ${D.plural(slots.length, ["окно", "окна", "окон"])}</span>
      </div>
      <div class="row" style="gap:6px">
        ${slots
          .map(
            (slot) =>
              `<button type="button" class="chip chip--free" data-free-date="${iso}" data-free-start="${slot.start}" title="Записать на ${slot.start}">
                ${U.esc(slot.start)}–${U.esc(slot.end)}
              </button>`,
          )
          .join("")}
      </div>
    </div>`;
  }

  /* ── Рендер ────────────────────────────────── */

  V.render = (ctx) => {
    const params = ctx.params;
    const view = ["day", "week", "month"].includes(params.get("view")) ? params.get("view") : "week";
    const iso = D.isISO(params.get("date")) ? params.get("date") : D.todayISO();
    const hourH = HOUR_H();

    const legend = `
      <div class="row legend-row" style="gap:12px;margin-bottom:12px;flex-wrap:wrap">
        ${["planned", "done", "cancelled_early", "cancelled_late", "no_show"]
          .map((id) => {
            const meta = D.STATUS[id];
            return `<span class="row" style="gap:6px;font-size:11.5px;color:var(--muted)">
              <i style="width:9px;height:9px;border-radius:3px;background:var(--st-${meta.tone})"></i>${U.esc(meta.short)}
            </span>`;
          })
          .join("")}
        <span class="row" style="gap:6px;font-size:11.5px;color:var(--muted)">
          <i style="width:9px;height:9px;border-radius:3px;background:var(--st-violet)"></i>Перенос
        </span>
        <span class="row" style="gap:6px;font-size:11.5px;color:var(--muted)">
          <i style="width:9px;height:9px;border-radius:3px;border:1px dashed var(--muted-2)"></i>Свободно
        </span>
      </div>`;

    const freeParam = params.get("free");
    const showFree = freeParam === null ? true : freeParam !== "0";

    let content = "";
    let extra = "";
    if (view === "month") {
      content = monthHtml(iso);
    } else if (view === "day") {
      content = gridHtml([iso], hourH, showFree);
      extra = agendaHtml(iso) + (showFree ? freeListHtml(iso) : "");
    } else {
      content = gridHtml(D.weekDays(iso), hourH, showFree);
    }

    const html = `
      <div class="cal-toolbar">
        <div class="cal-toolbar__nav">
          <button type="button" class="icon-btn" data-step="-1" aria-label="Назад">${U.icon("chevronLeft")}</button>
          <button type="button" class="icon-btn" data-step="1" aria-label="Вперёд">${U.icon("chevronRight")}</button>
        </div>
        <div class="cal-toolbar__title">${U.esc(periodTitle(view, iso))}</div>
        <button type="button" class="btn btn--soft btn--sm" data-today>Сегодня</button>
        <input class="input" type="date" value="${iso}" data-jump style="width:auto;padding:7px 10px;font-size:13px" />
        <div class="cal-toolbar__spacer"></div>
        <button type="button" class="btn btn--soft btn--sm ${showFree ? "is-on" : ""}" data-free-toggle title="Показывать свободные окна">
          ${U.icon("clock", 15)}Окна
        </button>
        <div class="segmented" data-view-switch>
          <button type="button" data-view="day" class="${view === "day" ? "is-active" : ""}">День</button>
          <button type="button" data-view="week" class="${view === "week" ? "is-active" : ""}">Неделя</button>
          <button type="button" data-view="month" class="${view === "month" ? "is-active" : ""}">Месяц</button>
        </div>
      </div>
      ${legend}
      <div class="cal">${content}</div>
      ${extra}
      <div class="row" style="margin-top:14px;gap:8px">
        <button type="button" class="btn btn--primary" data-add>${U.icon("plus", 16)}Добавить занятие</button>
        <button type="button" class="btn btn--soft" data-series>${U.icon("repeat", 16)}Регулярное расписание</button>
      </div>`;

    const go = (nextIso, nextView, free) => {
      const freeFlag = free === undefined ? (showFree ? "1" : "0") : free;
      root.NJ.app.go(`calendar?date=${nextIso}&view=${nextView || view}&free=${freeFlag}`);
    };

    return {
      title: "Календарь",
      subtitle: "Расписание занятий: день, неделя, месяц",
      actions: [{ label: "Новое занятие", icon: "plus", variant: "primary", onClick: () => F.sessionForm({ defaults: { date: iso } }) }],
      html,
      mount(el) {
        el.addEventListener("click", (event) => {
          const session = event.target.closest("[data-session]");
          if (session) {
            F.sessionCard(session.dataset.session);
            return;
          }

          // Свободное окно: сразу предложить записать на это время
          const freeSlot = event.target.closest("[data-free-start]");
          if (freeSlot) {
            F.sessionForm({ defaults: { date: freeSlot.dataset.freeDate, start: freeSlot.dataset.freeStart } });
            return;
          }

          if (event.target.closest("[data-free-toggle]")) {
            go(iso, view, showFree ? "0" : "1");
            return;
          }

          const step = event.target.closest("[data-step]");
          if (step) {
            go(shift(view, iso, Number(step.dataset.step)));
            return;
          }
          if (event.target.closest("[data-today]")) {
            go(D.todayISO());
            return;
          }
          const viewBtn = event.target.closest("[data-view]");
          if (viewBtn) {
            go(iso, viewBtn.dataset.view);
            return;
          }
          const dayCell = event.target.closest("[data-day]");
          if (dayCell) {
            go(dayCell.dataset.day, "day");
            return;
          }
          if (event.target.closest("[data-add]")) {
            F.sessionForm({ defaults: { date: iso } });
            return;
          }
          if (event.target.closest("[data-series]")) {
            F.sessionForm({ defaults: { date: iso, repeat: true } });
            return;
          }

          // Клик по свободному месту в сетке — новая запись на это время
          const col = event.target.closest("[data-col]");
          if (col && !event.target.closest(".session-block")) {
            const rect = col.getBoundingClientRect();
            const offset = event.clientY - rect.top;
            const minutes = startHour() * 60 + (offset / hourH) * 60;
            const rounded = D.minToTime(D.clamp(roundTo(minutes, 30), startHour() * 60, endHour() * 60 - 30));
            F.sessionForm({ defaults: { date: col.dataset.col, start: rounded } });
          }
        });

        const jump = el.querySelector("[data-jump]");
        if (jump) {
          jump.addEventListener("change", () => {
            if (D.isISO(jump.value)) go(jump.value);
          });
        }
      },
    };
  };

  root.NJ.views = root.NJ.views || {};
  root.NJ.views.calendar = V;
})(typeof window !== "undefined" ? window : globalThis);
