/* ─────────────────────────────────────────────
   НейроЖурнал — бизнес-правила (чистые функции)
   Никакого DOM: этот слой можно тестировать отдельно.
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = {};

  /* ── Константы ─────────────────────────────── */

  D.STATUS = {
    planned: {
      id: "planned",
      label: "Запланировано",
      short: "План",
      tone: "blue",
      charge: false,
      earnings: false,
    },
    done: {
      id: "done",
      label: "Проведено",
      short: "Проведено",
      tone: "green",
      charge: true,
      earnings: true,
    },
    cancelled_early: {
      id: "cancelled_early",
      label: "Отмена заранее (≥ 6 ч)",
      short: "Отмена",
      tone: "grey",
      charge: false,
      earnings: false,
    },
    cancelled_late: {
      id: "cancelled_late",
      label: "Поздняя отмена (< 6 ч)",
      short: "Поздняя отмена",
      tone: "amber",
      charge: true,
      earnings: true,
    },
    no_show: {
      id: "no_show",
      label: "Неявка",
      short: "Неявка",
      tone: "red",
      charge: true,
      earnings: true,
    },
  };

  /** Псевдостатус только для отображения: занятие перенесено, но ещё в плане. */
  D.MOVED = {
    id: "moved",
    label: "Перенесено",
    short: "Перенос",
    tone: "violet",
    charge: false,
    earnings: false,
  };

  D.CANCEL_MODES = {
    early: { id: "early", status: "cancelled_early", label: "Предупредили за 6 часов или раньше" },
    late: { id: "late", status: "cancelled_late", label: "Предупредили менее чем за 6 часов" },
    no_show: { id: "no_show", status: "no_show", label: "Не предупредили, ребёнок не пришёл" },
  };

  D.SUBSCRIPTION_SIZES = [4, 8, 12];

  D.WEEKDAYS_SHORT = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
  D.WEEKDAYS_FULL = ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"];
  D.MONTHS = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
  ];
  D.MONTHS_NOM = [
    "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
  ];

  /* ── Идентификаторы и числа ────────────────── */

  D.uid = (prefix) =>
    `${prefix || "id"}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

  D.clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  D.isNum = (v) => typeof v === "number" && Number.isFinite(v);

  /* ── Даты (всё в локальной зоне, без UTC-сдвигов) ── */

  const pad2 = (n) => String(n).padStart(2, "0");

  D.toISO = (date) =>
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

  D.todayISO = () => D.toISO(new Date());

  D.fromISO = (iso) => {
    const [y, m, d] = String(iso).split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };

  D.isISO = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

  D.addDays = (iso, days) => {
    const d = D.fromISO(iso);
    d.setDate(d.getDate() + days);
    return D.toISO(d);
  };

  D.diffDays = (aISO, bISO) =>
    Math.round((D.fromISO(bISO) - D.fromISO(aISO)) / 86400000);

  /** День недели в ISO-нумерации: 1 = понедельник … 7 = воскресенье. */
  D.isoWeekday = (iso) => {
    const d = D.fromISO(iso).getDay();
    return d === 0 ? 7 : d;
  };

  D.startOfWeek = (iso) => D.addDays(iso, -(D.isoWeekday(iso) - 1));

  D.startOfMonth = (iso) => `${iso.slice(0, 7)}-01`;

  D.endOfMonth = (iso) => {
    const d = D.fromISO(iso);
    return D.toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  };

  D.addMonths = (iso, n) => {
    const d = D.fromISO(iso);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return D.toISO(d);
  };

  /* ── Время (минуты от полуночи) ────────────── */

  D.timeToMin = (time) => {
    const [h, m] = String(time || "0:0").split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  D.minToTime = (min) => {
    const m = D.clamp(Math.round(min), 0, 24 * 60);
    return `${pad2(Math.floor(m / 60) % 24)}:${pad2(m % 60)}`;
  };

  D.addMinutes = (time, minutes) => D.minToTime(D.timeToMin(time) + minutes);

  D.sessionEnd = (start, duration) => D.addMinutes(start, duration || 40);

  /** Длительность в минутах между двумя временами (в пределах суток). */
  D.durationBetween = (start, end) => {
    const diff = D.timeToMin(end) - D.timeToMin(start);
    return diff > 0 ? diff : 40;
  };

  /* ── Форматирование ────────────────────────── */

  const moneyFmt = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

  D.money = (value) => `${moneyFmt.format(Math.round(Number(value) || 0))} ₽`;

  D.plural = (n, forms) => {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    if (last === 1) return forms[0];
    return forms[2];
  };

  D.lessons = (n) => `${n} ${D.plural(n, ["занятие", "занятия", "занятий"])}`;

  D.formatDate = (iso) => {
    const d = D.fromISO(iso);
    return `${d.getDate()} ${D.MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  };

  D.formatDateShort = (iso) => {
    const d = D.fromISO(iso);
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;
  };

  D.formatDateNumeric = (iso) => {
    const d = D.fromISO(iso);
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
  };

  D.weekdayName = (iso) => D.WEEKDAYS_FULL[D.isoWeekday(iso) - 1];

  D.formatWeekday = (iso) => D.WEEKDAYS_SHORT[D.isoWeekday(iso) - 1];

  D.formatDateWithWeekday = (iso) =>
    `${D.fromISO(iso).getDate()} ${D.MONTHS[D.fromISO(iso).getMonth()]}, ${D.weekdayName(iso)}`;

  /** «6 декабря», «Сегодня», «Завтра», «Вчера». */
  D.humanDate = (iso, today) => {
    const base = today || D.todayISO();
    const diff = D.diffDays(base, iso);
    if (diff === 0) return "Сегодня";
    if (diff === 1) return "Завтра";
    if (diff === -1) return "Вчера";
    return D.formatDateShort(iso);
  };

  D.monthTitle = (iso) => {
    const d = D.fromISO(iso);
    return `${D.MONTHS_NOM[d.getMonth()]} ${d.getFullYear()}`;
  };

  D.nowTime = () => {
    const d = new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };

  D.nowISO = () => new Date().toISOString();

  /* ── Сетка календаря ───────────────────────── */

  /** Матрица месяца: 6 недель по 7 дней, неделя начинается с понедельника. */
  D.monthMatrix = (iso) => {
    const first = D.startOfMonth(iso);
    const gridStart = D.startOfWeek(first);
    const weeks = [];
    for (let w = 0; w < 6; w += 1) {
      const row = [];
      for (let d = 0; d < 7; d += 1) row.push(D.addDays(gridStart, w * 7 + d));
      weeks.push(row);
    }
    return weeks;
  };

  D.weekDays = (iso) => {
    const start = D.startOfWeek(iso);
    return Array.from({ length: 7 }, (_, i) => D.addDays(start, i));
  };

  /* ── Возраст ───────────────────────────────── */

  D.ageYears = (birthISO, today) => {
    if (!D.isISO(birthISO)) return null;
    const b = D.fromISO(birthISO);
    const now = D.fromISO(today || D.todayISO());
    let age = now.getFullYear() - b.getFullYear();
    const beforeBirthday =
      now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate());
    if (beforeBirthday) age -= 1;
    return age >= 0 ? age : null;
  };

  D.ageLabel = (birthISO) => {
    const age = D.ageYears(birthISO);
    if (age === null) return "";
    return `${age} ${D.plural(age, ["год", "года", "лет"])}`;
  };

  /* ── Статусы ───────────────────────────────── */

  D.status = (id) => D.STATUS[id] || D.STATUS.planned;

  D.isChargeable = (statusId) => Boolean(D.status(statusId).charge);

  D.isMoved = (session) =>
    Boolean(session && Array.isArray(session.moves) && session.moves.length > 0) &&
    session.status === "planned";

  /** Статус для отображения: planned + наличие переносов → «перенесено». */
  D.displayStatus = (session) => (D.isMoved(session) ? D.MOVED : D.status(session.status));

  D.statusTone = (session) => D.displayStatus(session).tone;

  /** Что произойдёт при выборе статуса — для подтверждений в интерфейсе. */
  D.statusEffect = (statusId, rate) => {
    const meta = D.status(statusId);
    return {
      charged: Boolean(meta.charge),
      earnings: meta.earnings ? Number(rate) || 0 : 0,
      label: meta.label,
    };
  };

  /* ── Абонементы ────────────────────────────── */

  D.subUsed = (subscription, sessions) =>
    sessions.filter((s) => s.subscriptionId === subscription.id && s.charged).length;

  D.subRemaining = (subscription, sessions) => subscription.size - D.subUsed(subscription, sessions);

  D.subPerLesson = (subscription) => {
    if (!subscription || !subscription.size) return 0;
    return Math.round((Number(subscription.price) || 0) / subscription.size);
  };

  /** Абонемент «действует» по дате: куплен/начат не позже даты и не закончился. */
  D.subCoversDate = (subscription, iso) => {
    if (!subscription) return false;
    const start = subscription.startDate || subscription.purchaseDate;
    if (start && start > iso) return false;
    if (subscription.endDate && subscription.endDate < iso) return false;
    return true;
  };

  D.subIsActive = (subscription, iso) => {
    if (!subscription) return false;
    if (subscription.closed) return false;
    return D.subCoversDate(subscription, iso || D.todayISO());
  };

  /* ── Регулярное расписание ─────────────────── */

  /**
   * Даты повторяющихся занятий серии.
   * series: { startDate, endDate, weekdays: [1..7], start, duration }
   * Возвращает [{ date, start, end }] в пределах горизонта untilISO.
   */
  D.seriesOccurrences = (series, untilISO) => {
    if (!series || !D.isISO(series.startDate)) return [];
    const out = [];
    const limit = [series.endDate || untilISO, untilISO].filter(Boolean).sort()[0];
    const from = series.startDate;
    if (!limit || limit < from) return [];
    const weekdays = (series.weekdays || []).map(Number);
    if (!weekdays.length) return [];
    const duration = Number(series.duration) || 40;

    // Начинаем с начала недели, чтобы не пропустить дни
    let cursor = D.startOfWeek(from);
    let guard = 0;
    while (cursor <= limit && guard < 800) {
      guard += 1;
      const wd = D.isoWeekday(cursor);
      if (weekdays.includes(wd) && cursor >= from && cursor <= limit) {
        out.push({
          date: cursor,
          start: series.start,
          end: D.sessionEnd(series.start, duration),
        });
      }
      cursor = D.addDays(cursor, 1);
    }
    return out;
  };

  /** Горизонт генерации: +3 месяца от сегодня или конец повтора. */
  D.horizon = (months) => D.addMonths(D.todayISO(), months || 3);

  /* ── Свободные окна ────────────────────────── */

  /**
   * Свободные слоты дня по рабочей сетке.
   * template: { times: ["08:00", ...], minutes: 40, workdays: [1..5] }
   * Слот считается свободным, если с ним не пересекается ни одно занятие.
   */
  D.freeSlots = (iso, sessions, template) => {
    const t = template || {};
    const times = t.times || [];
    const minutes = Number(t.minutes) || 40;
    const workdays = t.workdays || [1, 2, 3, 4, 5];
    if (!workdays.includes(D.isoWeekday(iso))) return [];

    const busy = (sessions || [])
      .filter((s) => s.date === iso)
      .map((s) => [D.timeToMin(s.start), D.timeToMin(s.end)]);

    return times
      .filter((time) => {
        const from = D.timeToMin(time);
        const to = from + minutes;
        return !busy.some(([bFrom, bTo]) => bFrom < to && from < bTo);
      })
      .map((time) => ({ start: time, end: D.sessionEnd(time, minutes) }));
  };

  /* ── Деньги и статистика ───────────────────── */

  D.sum = (list, pick) => list.reduce((acc, item) => acc + (Number(pick ? pick(item) : item) || 0), 0);

  D.countBy = (list, pick) =>
    list.reduce((acc, item) => {
      const key = pick(item);
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

  /** Средний чек за занятие по абонементу. */
  D.avgCheck = (subscriptions) => {
    if (!subscriptions.length) return 0;
    const totalPrice = D.sum(subscriptions, (s) => s.price);
    const totalLessons = D.sum(subscriptions, (s) => s.size);
    return totalLessons ? Math.round(totalPrice / totalLessons) : 0;
  };

  root.NJ = root.NJ || {};
  root.NJ.domain = D;

  if (typeof module !== "undefined" && module.exports) module.exports = D;
})(typeof window !== "undefined" ? window : globalThis);
