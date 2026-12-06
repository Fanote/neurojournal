/* ─────────────────────────────────────────────
   НейроЖурнал — первоначальное заполнение
   Создаёт карточки детей и регулярные занятия из реального
   расписания. Без фиктивной истории, списаний и начислений.
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;

  const S = {};

  // Реальное расписание действует с первого понедельника ноября 2026
  S.HISTORY_START = "2026-11-02";
  S.VERSION = 2;

  /** Ближайший понедельник (сегодня, если сегодня понедельник). */
  function nextMonday(fromISO) {
    const iso = fromISO || D.todayISO();
    const weekday = D.isoWeekday(iso);
    return weekday === 1 ? iso : D.addDays(iso, 8 - weekday);
  }

  /** Уникальные имена из расписания. */
  function childNames() {
    const names = new Set();
    Object.values(root.NJ.scheduleWeek.occupied).forEach((day) => {
      Object.values(day).forEach((name) => names.add(name));
    });
    return [...names].sort((a, b) => a.localeCompare(b, "ru"));
  }

  S.status = () => {
    const meta = store.meta() || {};
    return meta.schedule || null;
  };

  S.needed = () => !S.status() && store.listChildren({ includeArchived: true }).length === 0;

  /**
   * Заполняет базу расписанием.
   * Идемпотентно: повторный вызов без force ничего не дублирует.
   */
  S.apply = (options) => {
    const opts = options || {};
    const data = root.NJ.scheduleWeek;
    const existingMeta = S.status();
    if (existingMeta && !opts.force) {
      return { skipped: true, reason: "already-applied", meta: existingMeta };
    }

    const startDate = opts.startDate || (existingMeta && existingMeta.startDate) || S.HISTORY_START;

    // Группируем по «ребёнок + время» — это станет одним регулярным занятием
    const groups = new Map();
    Object.entries(data.occupied).forEach(([weekday, slots]) => {
      Object.entries(slots).forEach(([time, name]) => {
        const key = `${name}|${time}`;
        if (!groups.has(key)) groups.set(key, { name, time, days: [] });
        groups.get(key).days.push(Number(weekday));
      });
    });

    // Одна карточка на имя (Степа и Степа 2 — разные имена, разные карточки)
    const byChild = new Map();
    groups.forEach((group) => {
      if (!byChild.has(group.name)) byChild.set(group.name, []);
      byChild.get(group.name).push(group);
    });

    const known = new Map();
    store.listChildren({ includeArchived: true }).forEach((child) => known.set(store.childName(child), child));

    let childrenCreated = 0;
    let seriesCreated = 0;
    let sessionsCreated = 0;

    byChild.forEach((list, name) => {
      let child = known.get(name);
      if (!child) {
        child = store.saveChild({
          firstName: name,
          lastName: "",
          birthDate: "",
          parentName: "",
          parentPhone: "",
          price: null,
          notes: "",
        });
        known.set(name, child);
        childrenCreated += 1;
      }

      list
        .sort((a, b) => a.time.localeCompare(b.time))
        .forEach((group) => {
          const result = store.saveSeries({
            childId: child.id,
            weekdays: group.days.sort((a, b) => a - b),
            startDate,
            endDate: "",
            start: group.time,
            duration: data.lessonMinutes,
            note: "",
          });
          if (result) {
            seriesCreated += 1;
            sessionsCreated += result.created;
          }
        });
    });

    const meta = {
      version: S.VERSION,
      appliedAt: D.nowISO(),
      startDate,
      historyStartDate: startDate,
      children: byChild.size,
      series: seriesCreated,
      sessionsPerWeek: data.totalSlots,
    };
    store.updateMeta({ schedule: meta });
    // фиксируем чистую точку восстановления сразу после заполнения
    store.snapshot("after-seed");

    return {
      skipped: false,
      startDate,
      childrenCreated,
      childrenTotal: byChild.size,
      seriesCreated,
      sessionsCreated,
      sessionsPerWeek: data.totalSlots,
      meta,
    };
  };

  /**
   * Доводит уже заполненную базу до актуальной версии:
   * продлевает регулярные занятия назад, до первого понедельника ноября.
   * Ничего не удаляет и не дублирует — только добирает недостающие даты.
   */
  S.upgrade = () => {
    const meta = S.status();
    if (!meta) return null;
    if ((meta.version || 1) >= S.VERSION) return null;
    if (store.listChildren({ includeArchived: true }).length === 0) return null;

    let created = 0;
    let seriesUpdated = 0;

    store.listSeries().forEach((series) => {
      if (!series.startDate || series.startDate <= S.HISTORY_START) return;
      const res = store.saveSeries({
        id: series.id,
        childId: series.childId,
        weekdays: series.weekdays,
        startDate: S.HISTORY_START,
        endDate: series.endDate || "",
        start: series.start,
        duration: series.duration,
        note: series.note,
      });
      if (res) {
        created += res.created;
        seriesUpdated += 1;
      }
    });

    store.updateMeta({
      schedule: {
        ...meta,
        version: S.VERSION,
        startDate: S.HISTORY_START,
        historyStartDate: S.HISTORY_START,
        upgradedAt: D.nowISO(),
      },
    });
    store.snapshot("after-backfill");

    return { created, seriesUpdated, startDate: S.HISTORY_START };
  };

  root.NJ.seed = S;
})(typeof window !== "undefined" ? window : globalThis);