/* ─────────────────────────────────────────────
   НейроЖурнал — хранилище и правила списания
   Локальная база в localStorage, версия схемы,
   авто-бэкапы, миграция, экспорт/импорт.
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;

  const KEY = "neurojournal.db.v1";
  const LEGACY_MOOD_KEY = "neurojournal.entries.v1";
  const BACKUP_PREFIX = "neurojournal.backup.";
  const SCHEMA_VERSION = 1;
  const MAX_BACKUPS = 7;

  const DEFAULT_SETTINGS = {
    rate: 400, // заработок специалиста за списанное занятие
    sessionMinutes: 40, // длительность занятия по умолчанию
    defaultPrice: 1000, // стоимость занятия для родителя по умолчанию
    specialistName: "",
    workdayStart: 8, // начало сетки календаря
    workdayEnd: 21, // конец сетки календаря
  };

  let db = null;
  const listeners = [];

  /* ── Служебное ─────────────────────────────── */

  function emptyDb() {
    const now = D.nowISO();
    return {
      schemaVersion: SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
      settings: { ...DEFAULT_SETTINGS },
      meta: {},
      children: [],
      subscriptions: [],
      sessions: [],
      series: [],
      legacy: { moodEntries: null, importedAt: null },
    };
  }

  function notify() {
    listeners.forEach((fn) => {
      try {
        fn(db);
      } catch (err) {
        console.error("Ошибка подписчика store:", err);
      }
    });
  }

  function readJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.warn("Повреждённые данные в", key, err);
      return null;
    }
  }

  function writeDb() {
    db.updatedAt = D.nowISO();
    localStorage.setItem(KEY, JSON.stringify(db));
  }

  /* ── Версионирование и миграция ────────────── */

  function migrate(data) {
    if (!data || typeof data !== "object") return emptyDb();
    let next = data;
    const from = Number(next.schemaVersion) || 0;

    // v0 → v1: структура могла прийти из ранних сборок без версии
    if (from < 1) {
      next = {
        ...emptyDb(),
        ...next,
        schemaVersion: SCHEMA_VERSION,
      };
    }

    // Гарантируем наличие всех коллекций и настроек
    next.settings = { ...DEFAULT_SETTINGS, ...(next.settings || {}) };
    next.children = Array.isArray(next.children) ? next.children : [];
    next.subscriptions = Array.isArray(next.subscriptions) ? next.subscriptions : [];
    next.sessions = Array.isArray(next.sessions) ? next.sessions : [];
    next.series = Array.isArray(next.series) ? next.series : [];
    next.legacy = { moodEntries: null, importedAt: null, ...(next.legacy || {}) };
    next.meta = next.meta && typeof next.meta === "object" ? next.meta : {};
    next.schemaVersion = SCHEMA_VERSION;

    // Нормализация записей — чтобы старые данные не ломали новые экраны
    next.children = next.children.map(normalizeChild).filter(Boolean);
    next.subscriptions = next.subscriptions.map(normalizeSubscription).filter(Boolean);
    next.sessions = next.sessions.map(normalizeSession).filter(Boolean);
    next.series = next.series.map(normalizeSeries).filter(Boolean);

    return next;
  }

  function normalizeChild(raw) {
    if (!raw || (!raw.firstName && !raw.name)) return null;

    // Имя и фамилия задаются явно. Разбиение по пробелу — только для старых записей,
    // где было одно поле name: «Степа 2» должно остаться именем целиком.
    let firstName = String(raw.firstName || "").trim();
    let lastName = String(raw.lastName || "").trim();
    if (!firstName && raw.name) {
      const parts = String(raw.name).trim().split(/\s+/);
      firstName = parts[0] || "";
      lastName = parts.slice(1).join(" ");
    }
    if (!firstName) return null;

    const priceRaw = raw.price;
    const price =
      priceRaw === null || priceRaw === undefined || priceRaw === ""
        ? null
        : Number.isFinite(Number(priceRaw))
          ? Number(priceRaw)
          : null;

    return {
      id: raw.id || D.uid("ch"),
      firstName,
      lastName,
      birthDate: D.isISO(raw.birthDate) ? raw.birthDate : "",
      parentName: raw.parentName || "",
      parentPhone: raw.parentPhone || "",
      startDate: D.isISO(raw.startDate) ? raw.startDate : "",
      price,
      notes: raw.notes || "",
      archived: Boolean(raw.archived),
      createdAt: raw.createdAt || D.nowISO(),
      updatedAt: raw.updatedAt || D.nowISO(),
    };
  }

  function normalizeSubscription(raw) {
    if (!raw || !raw.childId) return null;
    return {
      id: raw.id || D.uid("sub"),
      childId: raw.childId,
      size: D.SUBSCRIPTION_SIZES.includes(Number(raw.size)) ? Number(raw.size) : 4,
      price: Number(raw.price) || 0,
      purchaseDate: D.isISO(raw.purchaseDate) ? raw.purchaseDate : D.todayISO(),
      startDate: D.isISO(raw.startDate) ? raw.startDate : raw.purchaseDate || D.todayISO(),
      endDate: D.isISO(raw.endDate) ? raw.endDate : "",
      comment: raw.comment || "",
      closed: Boolean(raw.closed),
      createdAt: raw.createdAt || D.nowISO(),
    };
  }

  function normalizeSession(raw) {
    if (!raw || !raw.date || !D.isISO(raw.date)) return null;
    const status = D.STATUS[raw.status] ? raw.status : "planned";
    const start = raw.start || "15:00";
    return {
      id: raw.id || D.uid("s"),
      childId: raw.childId || "",
      subscriptionId: raw.subscriptionId || null,
      date: raw.date,
      start,
      end: raw.end || D.sessionEnd(start, raw.duration),
      status,
      charged: Boolean(raw.charged),
      earnings: Number(raw.earnings) || 0,
      cancel: raw.cancel || null,
      moves: Array.isArray(raw.moves) ? raw.moves : [],
      seriesId: raw.seriesId || null,
      customized: Boolean(raw.customized),
      note: raw.note || "",
      completedAt: raw.completedAt || null,
      createdAt: raw.createdAt || D.nowISO(),
      updatedAt: raw.updatedAt || D.nowISO(),
    };
  }

  function normalizeSeries(raw) {
    if (!raw || !D.isISO(raw.startDate) || !Array.isArray(raw.weekdays) || !raw.weekdays.length) return null;
    return {
      id: raw.id || D.uid("ser"),
      childId: raw.childId || "",
      weekdays: raw.weekdays.map(Number).filter((n) => n >= 1 && n <= 7),
      startDate: raw.startDate,
      endDate: D.isISO(raw.endDate) ? raw.endDate : "",
      start: raw.start || "15:00",
      duration: Number(raw.duration) || 40,
      note: raw.note || "",
      createdAt: raw.createdAt || D.nowISO(),
    };
  }

  /* ── Бэкапы ────────────────────────────────── */

  function backupKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(BACKUP_PREFIX)) keys.push(k);
    }
    return keys.sort(); // имена содержат ISO-время → сортировка = хронология
  }

  function pruneBackups() {
    const keys = backupKeys();
    while (keys.length > MAX_BACKUPS) {
      const oldest = keys.shift();
      localStorage.removeItem(oldest);
    }
  }

  function snapshot(reason) {
    if (!db) return null;
    const at = D.nowISO();
    const key = `${BACKUP_PREFIX}${at.replace(/[:.]/g, "-")}`;
    try {
      localStorage.setItem(key, JSON.stringify({ at, reason: reason || "auto", data: db }));
      pruneBackups();
      return key;
    } catch (err) {
      console.warn("Не удалось создать резервную копию", err);
      return null;
    }
  }

  function autoBackupIfNeeded() {
    const keys = backupKeys();
    const today = D.todayISO();
    const hasToday = keys.some((k) => {
      const payload = readJson(k);
      return payload && payload.at && payload.at.slice(0, 10) === today;
    });
    if (!hasToday) snapshot("daily");
  }

  function backups() {
    return backupKeys()
      .map((key) => {
        const payload = readJson(key);
        if (!payload) return null;
        return {
          key,
          at: payload.at,
          reason: payload.reason || "auto",
          size: (localStorage.getItem(key) || "").length,
          children: (payload.data && payload.data.children ? payload.data.children.length : 0),
          sessions: (payload.data && payload.data.sessions ? payload.data.sessions.length : 0),
        };
      })
      .filter(Boolean)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }

  function restoreBackup(key) {
    const payload = readJson(key);
    if (!payload || !payload.data) return false;
    snapshot("before-restore");
    db = migrate(payload.data);
    writeDb();
    notify();
    return true;
  }

  /* ── Инициализация ─────────────────────────── */

  function init() {
    const stored = readJson(KEY);
    db = migrate(stored || emptyDb());

    // Сохраняем данные старой версии (дневник настроения), ничего не удаляя
    const legacyMood = readJson(LEGACY_MOOD_KEY);
    if (Array.isArray(legacyMood) && legacyMood.length && !db.legacy.moodEntries) {
      db.legacy.moodEntries = legacyMood;
      db.legacy.importedAt = D.nowISO();
    }

    if (!stored) writeDb();
    else writeDb(); // нормализуем и фиксируем актуальную схему
    autoBackupIfNeeded();
    notify();
    return db;
  }

  /* ── Настройки ─────────────────────────────── */

  function settings() {
    return db.settings;
  }

  function updateSettings(patch) {
    db.settings = { ...db.settings, ...patch };
    writeDb();
    notify();
    return db.settings;
  }

  function rate() {
    return Number(db.settings.rate) || 400;
  }

  /* ── Служебные отметки базы ────────────────── */

  function meta() {
    return db.meta || {};
  }

  function updateMeta(patch) {
    db.meta = { ...(db.meta || {}), ...patch };
    writeDb();
    return db.meta;
  }

  /* ── Дети ──────────────────────────────────── */

  function listChildren(opts) {
    const options = opts || {};
    return db.children
      .filter((c) => (options.includeArchived ? true : !c.archived))
      .sort((a, b) => a.firstName.localeCompare(b.firstName, "ru"));
  }

  function getChild(id) {
    return db.children.find((c) => c.id === id) || null;
  }

  function childName(child) {
    if (!child) return "Без имени";
    return `${child.firstName} ${child.lastName}`.trim();
  }

  function saveChild(data) {
    if (data.id) {
      const existing = getChild(data.id);
      if (!existing) return null;
      Object.assign(existing, data, { id: existing.id, updatedAt: D.nowISO() });
      existing.price = data.price === "" || data.price === null || data.price === undefined ? null : Number(data.price);
      writeDb();
      notify();
      return existing;
    }
    const child = normalizeChild({ ...data, id: D.uid("ch"), createdAt: D.nowISO() });
    if (!child) return null;
    db.children.push(child);
    writeDb();
    notify();
    return child;
  }

  function archiveChild(id, archived) {
    const child = getChild(id);
    if (!child) return false;
    child.archived = archived !== false;
    child.updatedAt = D.nowISO();
    writeDb();
    notify();
    return true;
  }

  function removeChild(id) {
    const child = getChild(id);
    if (!child) return false;
    const removed = {
      child,
      sessions: db.sessions.filter((s) => s.childId === id),
      subscriptions: db.subscriptions.filter((s) => s.childId === id),
      series: db.series.filter((s) => s.childId === id),
    };
    db.children = db.children.filter((c) => c.id !== id);
    db.sessions = db.sessions.filter((s) => s.childId !== id);
    db.subscriptions = db.subscriptions.filter((s) => s.childId !== id);
    db.series = db.series.filter((s) => s.childId !== id);
    writeDb();
    notify();
    return removed;
  }

  function restoreChild(removed) {
    if (!removed) return false;
    db.children.push(removed.child);
    db.sessions.push(...removed.sessions);
    db.subscriptions.push(...removed.subscriptions);
    db.series.push(...removed.series);
    writeDb();
    notify();
    return true;
  }

  /* ── Абонементы ────────────────────────────── */

  function listSubscriptions(filter) {
    const f = filter || {};
    return db.subscriptions
      .filter((s) => (f.childId ? s.childId === f.childId : true))
      .sort((a, b) => String(b.purchaseDate).localeCompare(String(a.purchaseDate)));
  }

  function getSubscription(id) {
    return db.subscriptions.find((s) => s.id === id) || null;
  }

  function usageFor(subscription) {
    return D.subUsed(subscription, db.sessions);
  }

  function remainingFor(subscription) {
    return D.subRemaining(subscription, db.sessions);
  }

  function saveSubscription(data) {
    if (data.id) {
      const existing = getSubscription(data.id);
      if (!existing) return null;
      Object.assign(existing, {
        childId: data.childId || existing.childId,
        size: Number(data.size) || existing.size,
        price: Number(data.price) || 0,
        purchaseDate: data.purchaseDate || existing.purchaseDate,
        startDate: data.startDate || data.purchaseDate || existing.startDate,
        endDate: data.endDate || "",
        comment: data.comment || "",
        closed: Boolean(data.closed),
      });
      writeDb();
      notify();
      return existing;
    }
    const sub = normalizeSubscription({ ...data, id: D.uid("sub") });
    if (!sub) return null;
    db.subscriptions.push(sub);
    writeDb();
    notify();
    return sub;
  }

  function removeSubscription(id) {
    const sub = getSubscription(id);
    if (!sub) return false;
    db.subscriptions = db.subscriptions.filter((s) => s.id !== id);
    db.sessions.forEach((s) => {
      if (s.subscriptionId === id) {
        s.subscriptionId = null;
      }
    });
    writeDb();
    notify();
    return sub;
  }

  /**
   * Абонемент, который «принимает» занятие на дату:
   * сначала с остатком, иначе последний действующий (перерасход виден в карточке).
   */
  function subscriptionForDate(childId, iso) {
    const candidates = db.subscriptions
      .filter((s) => s.childId === childId && !s.closed && D.subCoversDate(s, iso))
      .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
    if (!candidates.length) return null;
    const withBalance = candidates.find((s) => remainingFor(s) > 0);
    if (withBalance) return withBalance;
    return candidates[candidates.length - 1];
  }

  function currentSubscription(childId, iso) {
    return subscriptionForDate(childId, iso || D.todayISO());
  }

  /* ── Занятия ───────────────────────────────── */

  function listSessions(filter) {
    const f = filter || {};
    let list = db.sessions.slice();
    if (f.from) list = list.filter((s) => s.date >= f.from);
    if (f.to) list = list.filter((s) => s.date <= f.to);
    if (f.childId) list = list.filter((s) => s.childId === f.childId);
    if (f.statuses && f.statuses.length) list = list.filter((s) => f.statuses.includes(s.status));
    if (f.excludeStatuses && f.excludeStatuses.length) {
      list = list.filter((s) => !f.excludeStatuses.includes(s.status));
    }
    if (f.charged === true) list = list.filter((s) => s.charged);
    if (f.charged === false) list = list.filter((s) => !s.charged);
    if (f.q) {
      const q = String(f.q).toLowerCase().trim();
      list = list.filter((s) => {
        const child = getChild(s.childId);
        const haystack = `${childName(child)} ${s.note || ""}`.toLowerCase();
        return haystack.includes(q);
      });
    }
    return list.sort((a, b) => {
      const byDate = a.date.localeCompare(b.date);
      return byDate !== 0 ? byDate : a.start.localeCompare(b.start);
    });
  }

  function getSession(id) {
    return db.sessions.find((s) => s.id === id) || null;
  }

  function sessionsForDay(iso) {
    return listSessions({ from: iso, to: iso });
  }

  function createSession(data) {
    const session = normalizeSession({
      ...data,
      id: D.uid("s"),
      createdAt: D.nowISO(),
      updatedAt: D.nowISO(),
      charged: false,
      earnings: 0,
    });
    if (!session) return null;
    db.sessions.push(session);
    writeDb();
    notify();
    return session;
  }

  function updateSession(id, patch) {
    const session = getSession(id);
    if (!session) return null;

    const next = { ...patch };
    const dateChanged = next.date && next.date !== session.date;
    const startChanged = next.start && next.start !== session.start;

    if (next.childId && next.childId !== session.childId) session.childId = next.childId;
    if (next.note !== undefined) session.note = next.note;

    if (dateChanged || startChanged) {
      session.moves = session.moves.concat([
        {
          from: { date: session.date, start: session.start },
          to: { date: next.date || session.date, start: next.start || session.start },
          at: D.nowISO(),
          comment: next.moveComment || "",
        },
      ]);
      session.date = next.date || session.date;
      session.start = next.start || session.start;
      session.end = D.sessionEnd(session.start, next.duration || D.durationBetween(session.start, session.end));
    } else if (next.start && next.end) {
      session.end = next.end;
    }

    if (next.duration) session.end = D.sessionEnd(session.start, next.duration);
    if (next.seriesId !== undefined) session.seriesId = next.seriesId;
    session.customized = true;
    session.updatedAt = D.nowISO();

    if (next.status && next.status !== session.status) {
      applyStatus(session, next.status, next);
    }

    writeDb();
    notify();
    return session;
  }

  /** Атомарно применяет статус и пересчитывает списание (без двойного списания). */
  function applyStatus(session, statusId, extra) {
    const meta = D.status(statusId);
    const options = extra || {};

    // снимаем прежнее списание, если оно было
    if (session.charged) {
      session.charged = false;
      session.earnings = 0;
    }

    session.status = meta.id;

    if (meta.charge) {
      const sub = subscriptionForDate(session.childId, session.date);
      session.subscriptionId = sub ? sub.id : null;
      session.charged = true;
      session.earnings = rate();
      session.completedAt = D.nowISO();
      session.cancel = null;
    } else {
      session.completedAt = null;
      session.cancel = null;
      if (session.status === "planned") {
        session.subscriptionId = null;
      }
    }

    if (options.cancelMode) {
      session.cancel = {
        mode: options.cancelMode,
        comment: options.comment || "",
        at: D.nowISO(),
      };
    }
    if (String(session.status).startsWith("cancelled")) {
      session.cancel = session.cancel || {
        mode: session.status === "cancelled_early" ? "early" : "late",
        comment: "",
        at: D.nowISO(),
      };
    }

    session.updatedAt = D.nowISO();
    return session;
  }

  function setStatus(id, statusId, extra) {
    const session = getSession(id);
    if (!session) return null;
    if (session.status === statusId) return session;
    applyStatus(session, statusId, extra);
    writeDb();
    notify();
    return session;
  }

  /**
   * Перенос: то же занятие переезжает на новую дату/время.
   * Старое время освобождается, списание не меняется, заработок не начисляется.
   */
  function moveSession(id, { date, start, comment }) {
    const session = getSession(id);
    if (!session) return { ok: false, error: "Занятие не найдено" };
    if (session.status !== "planned") {
      return { ok: false, error: "Перенести можно только запланированное занятие" };
    }
    if (!D.isISO(date) || !start) return { ok: false, error: "Укажите новую дату и время" };

    const duration = D.durationBetween(session.start, session.end);
    session.moves = session.moves.concat([
      {
        from: { date: session.date, start: session.start },
        to: { date, start },
        at: D.nowISO(),
        comment: comment || "",
      },
    ]);
    session.date = date;
    session.start = start;
    session.end = D.sessionEnd(start, duration);
    session.updatedAt = D.nowISO();
    writeDb();
    notify();
    return { ok: true, session };
  }

  function removeSession(id) {
    const session = getSession(id);
    if (!session) return false;
    db.sessions = db.sessions.filter((s) => s.id !== id);
    writeDb();
    notify();
    return session;
  }

  function restoreSession(session) {
    if (!session) return false;
    db.sessions.push(session);
    writeDb();
    notify();
    return true;
  }

  /* ── Регулярные расписания ─────────────────── */

  function listSeries(childId) {
    return db.series.filter((s) => (childId ? s.childId === childId : true));
  }

  function getSeries(id) {
    return db.series.find((s) => s.id === id) || null;
  }

  function saveSeries(data) {
    let series = data.id ? getSeries(data.id) : null;
    if (series) {
      Object.assign(series, {
        childId: data.childId || series.childId,
        weekdays: (data.weekdays || series.weekdays).map(Number),
        startDate: data.startDate || series.startDate,
        endDate: data.endDate || "",
        start: data.start || series.start,
        duration: Number(data.duration) || series.duration,
        note: data.note !== undefined ? data.note : series.note,
      });
    } else {
      series = normalizeSeries({ ...data, id: D.uid("ser") });
      if (!series) return null;
      db.series.push(series);
    }
    const generated = generateSeries(series, { silent: true });
    writeDb();
    notify();
    return { series, created: generated.created, updated: generated.updated };
  }

  /** Догенерирует занятия серии. Существующие не дублируются и не удаляются. */
  function generateSeries(series, opts) {
    const options = opts || {};
    const horizon = D.horizon(3);
    const until = series.endDate && series.endDate < horizon ? series.endDate : horizon;
    const occurrences = D.seriesOccurrences(series, until);
    let created = 0;
    let updated = 0;

    occurrences.forEach((occ) => {
      const id = `s_${series.id}_${occ.date}`;
      const existing = db.sessions.find((s) => s.id === id);

      if (!existing) {
        // не дублируем занятие, если у ребёнка уже есть занятие на это время
        const clash = db.sessions.find(
          (s) => s.childId === series.childId && s.date === occ.date && s.start === occ.start,
        );
        if (clash) return;
        db.sessions.push(
          normalizeSession({
            id,
            childId: series.childId,
            date: occ.date,
            start: occ.start,
            end: occ.end,
            status: "planned",
            seriesId: series.id,
            note: series.note || "",
            createdAt: D.nowISO(),
          }),
        );
        created += 1;
      } else if (
        existing.status === "planned" &&
        !existing.customized &&
        (existing.start !== occ.start || existing.childId !== series.childId)
      ) {
        existing.start = occ.start;
        existing.end = occ.end;
        existing.childId = series.childId;
        existing.updatedAt = D.nowISO();
        updated += 1;
      }
    });

    if (!options.silent) {
      writeDb();
      notify();
    }
    return { created, updated };
  }

  function generateAllSeries() {
    let created = 0;
    db.series.forEach((series) => {
      const res = generateSeries(series, { silent: true });
      created += res.created + res.updated;
    });
    return created;
  }

  function removeSeries(id, { deleteFuture } = {}) {
    const series = getSeries(id);
    if (!series) return false;
    db.series = db.series.filter((s) => s.id !== id);
    if (deleteFuture) {
      const today = D.todayISO();
      db.sessions = db.sessions.filter(
        (s) => !(s.seriesId === id && s.status === "planned" && s.date >= today),
      );
    }
    writeDb();
    notify();
    return series;
  }

  /* ── Экспорт / импорт ──────────────────────── */

  function exportPayload() {
    return {
      app: "НейроЖурнал",
      schemaVersion: SCHEMA_VERSION,
      exportedAt: D.nowISO(),
      data: db,
    };
  }

  function exportJSON() {
    return JSON.stringify(exportPayload(), null, 2);
  }

  function importJSON(text) {
    const parsed = typeof text === "string" ? JSON.parse(text) : text;
    const payload = parsed && parsed.data ? parsed.data : parsed;
    if (!payload || typeof payload !== "object") throw new Error("Неверный формат файла");
    if (!Array.isArray(payload.children) && !Array.isArray(payload.sessions)) {
      throw new Error("В файле нет данных НейроЖурнала");
    }
    snapshot("before-import");
    const next = migrate(payload);
    db = next;
    writeDb();
    notify();
    return {
      children: db.children.length,
      sessions: db.sessions.length,
      subscriptions: db.subscriptions.length,
    };
  }

  function clearAll() {
    snapshot("before-clear");
    db = emptyDb();
    writeDb();
    notify();
  }

  function storageSize() {
    let total = 0;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith("neurojournal.")) {
        total += (localStorage.getItem(key) || "").length;
      }
    }
    return total;
  }

  /* ── Экспорт API ───────────────────────────── */

  root.NJ.store = {
    KEY,
    SCHEMA_VERSION,
    init,
    onChange(fn) {
      listeners.push(fn);
      return () => {
        const i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    },
    get db() {
      return db;
    },
    rate,
    settings,
    updateSettings,
    meta,
    updateMeta,
    listChildren,
    getChild,
    childName,
    saveChild,
    archiveChild,
    removeChild,
    restoreChild,

    listSubscriptions,
    getSubscription,
    saveSubscription,
    removeSubscription,
    usageFor,
    remainingFor,
    currentSubscription,
    subscriptionForDate,

    listSessions,
    getSession,
    sessionsForDay,
    createSession,
    updateSession,
    setStatus,
    moveSession,
    removeSession,
    restoreSession,

    listSeries,
    getSeries,
    saveSeries,
    generateSeries,
    generateAllSeries,
    removeSeries,

    exportPayload,
    exportJSON,
    importJSON,
    clearAll,
    snapshot,
    backups,
    restoreBackup,
    storageSize,
  };
})(typeof window !== "undefined" ? window : globalThis);
