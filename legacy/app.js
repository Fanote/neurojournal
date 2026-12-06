/* ─────────────────────────────────────────────
   Нейрожурнал — логика приложения
   Чистый JS без зависимостей. Все данные — в localStorage.
   ───────────────────────────────────────────── */

(() => {
  "use strict";

  const STORAGE_KEY = "neurojournal.entries.v1";
  const THEME_KEY = "neurojournal.theme";
  const DAY_MS = 86400000;

  const SERIES = [
    { key: "mood", label: "Настроение", color: "--mood" },
    { key: "energy", label: "Энергия", color: "--energy" },
    { key: "focus", label: "Фокус", color: "--focus" },
  ];

  const QUICK_TAGS = ["спорт", "прогулка", "работа", "стресс", "сон", "медитация", "общение", "отдых"];

  const state = {
    entries: [],
    editingId: null,
    range: 14,
    search: "",
    tag: "",
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ── Даты ───────────────────────────────────── */

  const pad2 = (n) => String(n).padStart(2, "0");

  /** Локальная дата в формате YYYY-MM-DD (без сдвига часового пояса). */
  const toISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  const todayISO = () => toISO(new Date());

  /** Разбор YYYY-MM-DD в локальную полночь. */
  const fromISO = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };

  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  const daysBetween = (aISO, bISO) =>
    Math.round((startOfDay(fromISO(bISO)) - startOfDay(fromISO(aISO))) / DAY_MS);

  const WEEKDAYS = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  const MONTHS = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
  ];

  const formatDate = (iso) => {
    const d = fromISO(iso);
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  };

  const formatShort = (iso) => {
    const d = fromISO(iso);
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;
  };

  /* ── Хранилище ──────────────────────────────── */

  function loadEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isValidEntry).map(normalizeEntry);
    } catch (err) {
      console.warn("Не удалось прочитать сохранённые записи", err);
      return [];
    }
  }

  let storageOk = true;

  function saveEntries() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
      storageOk = true;
    } catch (err) {
      storageOk = false;
      toast("Не удалось сохранить: хранилище браузера недоступно");
      console.warn("Ошибка записи в localStorage", err);
    }
  }

  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function isValidEntry(e) {
    return Boolean(e) && typeof e.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.date);
  }

  function normalizeEntry(e) {
    return {
      id: String(e.id || e.date),
      date: e.date,
      mood: isNum(e.mood) ? clamp(e.mood, 1, 10) : 5,
      energy: isNum(e.energy) ? clamp(e.energy, 1, 10) : 5,
      focus: isNum(e.focus) ? clamp(e.focus, 1, 10) : 5,
      sleep: isNum(e.sleep) ? clamp(e.sleep, 0, 14) : null,
      tags: Array.isArray(e.tags) ? e.tags.filter((t) => typeof t === "string" && t.trim()).slice(0, 12) : [],
      note: typeof e.note === "string" ? e.note : "",
      updatedAt: e.updatedAt || new Date().toISOString(),
    };
  }

  const sortDesc = (list) => [...list].sort((a, b) => b.date.localeCompare(a.date));
  const sortAsc = (list) => [...list].sort((a, b) => a.date.localeCompare(b.date));

  /* ── Тема ───────────────────────────────────── */

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#f5f7fa" : "#0e1116");
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
    const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    applyTheme(saved || (prefersLight ? "light" : "dark"));
  }

  /* ── Уведомления ────────────────────────────── */

  let toastTimer = null;

  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add("is-visible"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("is-visible");
      setTimeout(() => { el.hidden = true; }, 220);
    }, 2600);
  }

  /* ── Форма ──────────────────────────────────── */

  const form = $("#entry-form");

  const fields = {
    date: $("#f-date"),
    mood: $("#f-mood"),
    energy: $("#f-energy"),
    focus: $("#f-focus"),
    sleep: $("#f-sleep"),
    tags: $("#f-tags"),
    note: $("#f-note"),
  };

  function syncRangeOutputs() {
    [["mood", "o-mood"], ["energy", "o-energy"], ["focus", "o-focus"]].forEach(([name, outId]) => {
      const out = $("#" + outId);
      if (out) out.textContent = fields[name].value;
    });
  }

  function renderQuickTags() {
    const box = $("#tag-chips");
    if (!box) return;
    box.textContent = "";
    QUICK_TAGS.forEach((tag) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = tag;
      btn.addEventListener("click", () => addTagToInput(tag));
      box.appendChild(btn);
    });
  }

  function parseTags(value) {
    return value
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .filter((t, i, arr) => arr.indexOf(t) === i)
      .slice(0, 12);
  }

  function addTagToInput(tag) {
    const current = parseTags(fields.tags.value);
    if (!current.includes(tag)) current.push(tag);
    fields.tags.value = current.join(", ");
  }

  function resetForm(keepDate = true) {
    state.editingId = null;
    $("#edit-badge").hidden = true;
    $("#save-btn").textContent = "Сохранить запись";
    fields.date.value = keepDate ? todayISO() : "";
    fields.mood.value = 7;
    fields.energy.value = 6;
    fields.focus.value = 6;
    fields.sleep.value = "";
    fields.tags.value = "";
    fields.note.value = "";
    syncRangeOutputs();
    $$(".entry-card").forEach((c) => c.classList.remove("is-editing"));
  }

  function fillForm(entry) {
    state.editingId = entry.id;
    fields.date.value = entry.date;
    fields.mood.value = entry.mood;
    fields.energy.value = entry.energy;
    fields.focus.value = entry.focus;
    fields.sleep.value = entry.sleep ?? "";
    fields.tags.value = entry.tags.join(", ");
    fields.note.value = entry.note;
    syncRangeOutputs();
    $("#edit-badge").hidden = false;
    $("#save-btn").textContent = "Обновить запись";
    $$(".entry-card").forEach((c) => c.classList.toggle("is-editing", c.dataset.id === entry.id));
    $("#entry-form").scrollIntoView({ behavior: "smooth", block: "start" });
    fields.note.focus({ preventScroll: true });
  }

  function handleSubmit(event) {
    event.preventDefault();

    const date = fields.date.value;
    if (!date) {
      toast("Укажите дату записи");
      fields.date.focus();
      return;
    }
    if (date > todayISO()) {
      toast("Дата не может быть в будущем");
      fields.date.focus();
      return;
    }

    const sleepRaw = fields.sleep.value;
    const sleep = sleepRaw === "" ? null : clamp(Number(sleepRaw), 0, 14);

    const payload = {
      date,
      mood: Number(fields.mood.value),
      energy: Number(fields.energy.value),
      focus: Number(fields.focus.value),
      sleep: isNum(sleep) ? sleep : null,
      tags: parseTags(fields.tags.value),
      note: fields.note.value.trim(),
      updatedAt: new Date().toISOString(),
    };

    // Правило: одна запись на дату. Если запись за эту дату уже есть — обновляем её.
    const editing = state.editingId ? state.entries.find((e) => e.id === state.editingId) : null;
    const sameDate = state.entries.find((e) => e.date === payload.date);
    const target = editing || sameDate;

    if (target) {
      Object.assign(target, payload);
      toast(state.editingId || sameDate ? "Запись обновлена" : "Запись сохранена");
    } else {
      state.entries.push({ id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, ...payload });
      toast("Запись сохранена");
    }

    saveEntries();
    resetForm(true);
    render();
  }

  /* ── Фильтры ────────────────────────────────── */

  function visibleEntries() {
    const q = state.search.trim().toLowerCase();
    return sortDesc(state.entries).filter((e) => {
      if (state.tag && !e.tags.includes(state.tag)) return false;
      if (!q) return true;
      const haystack = `${e.note} ${e.tags.join(" ")}`.toLowerCase();
      return haystack.includes(q);
    });
  }

  /* ── Статистика ─────────────────────────────── */

  function average(list) {
    if (!list.length) return null;
    return list.reduce((sum, v) => sum + v, 0) / list.length;
  }

  function renderStats() {
    const all = state.entries;
    $("#stat-total").textContent = String(all.length);

    // Серия: сколько дней подряд есть записи (считаем от сегодня или вчера).
    const dates = new Set(all.map((e) => e.date));
    let streak = 0;
    let cursor = new Date();
    if (!dates.has(toISO(cursor))) cursor = new Date(Date.now() - DAY_MS);
    while (dates.has(toISO(cursor))) {
      streak += 1;
      cursor = new Date(cursor.getTime() - DAY_MS);
    }
    $("#stat-streak").textContent = String(streak);

    const weekAgoISO = toISO(new Date(Date.now() - 6 * DAY_MS));
    const week = all.filter((e) => e.date >= weekAgoISO);

    const moodAvg = average(week.map((e) => e.mood));
    $("#stat-mood").textContent = moodAvg === null ? "—" : moodAvg.toFixed(1);

    const sleepAvg = average(week.filter((e) => isNum(e.sleep)).map((e) => e.sleep));
    $("#stat-sleep").textContent = sleepAvg === null ? "—" : `${sleepAvg.toFixed(1)} ч`;
  }

  /* ── График ─────────────────────────────────── */

  const cssVar = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#67e8f9";

  function rangeEntries() {
    const fromDate = toISO(new Date(Date.now() - (state.range - 1) * DAY_MS));
    return sortAsc(state.entries.filter((e) => e.date >= fromDate));
  }

  function drawChart() {
    const canvas = $("#chart");
    const empty = $("#chart-empty");
    if (!canvas) return;

    const data = rangeEntries();
    if (empty) empty.hidden = data.length > 0;

    const wrap = canvas.parentElement;
    const width = Math.max(280, wrap.clientWidth);
    const height = Math.max(180, wrap.clientHeight);
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (!data.length) return;

    const pad = { top: 14, right: 14, bottom: 26, left: 30 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const borderColor = cssVar("--border");
    const mutedColor = cssVar("--muted");

    const yFor = (value) => pad.top + plotH - (value / 10) * plotH;

    // Сетка и подписи оси Y
    ctx.font = "11px " + (cssVar("--font") || "system-ui, sans-serif");
    ctx.fillStyle = mutedColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let v = 0; v <= 10; v += 2) {
      const y = Math.round(yFor(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();
      ctx.fillText(String(v), pad.left - 8, y);
    }

    // Ось X: диапазон дат
    const spanDays = Math.max(1, state.range - 1);
    const startISO = toISO(new Date(Date.now() - spanDays * DAY_MS));
    const endISO = todayISO();
    const xFor = (iso) => pad.left + (daysBetween(startISO, iso) / spanDays) * plotW;

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    [startISO, todayISO()].forEach((iso, i) => {
      const x = i === 0 ? pad.left + 12 : pad.left + plotW - 12;
      ctx.fillText(formatShort(iso), x, pad.top + plotH + 8);
    });

    // Линии по сериям
    SERIES.forEach((series) => {
      const color = cssVar(series.color);
      const points = data.map((e) => ({ x: xFor(e.date), y: yFor(e[series.key]), v: e[series.key] }));
      if (!points.length) return;

      // Мягкая заливка под линией
      const gradient = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
      gradient.addColorStop(0, hexToRgba(color, 0.20));
      gradient.addColorStop(1, hexToRgba(color, 0.01));
      ctx.beginPath();
      ctx.moveTo(points[0].x, pad.top + plotH);
      points.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(points[points.length - 1].x, pad.top + plotH);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();

      // Сама линия
      ctx.beginPath();
      points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();

      // Точки
      points.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      });
    });
  }

  /** #rrggbb → rgba(...) с нужной прозрачностью. */
  function hexToRgba(color, alpha) {
    const hex = color.replace("#", "").trim();
    if (hex.length === 3) {
      const [r, g, b] = hex.split("").map((c) => parseInt(c + c, 16));
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return color;
  }

  /* ── Список записей ─────────────────────────── */

  function renderTagFilter() {
    const select = $("#tag-filter");
    if (!select) return;
    const tags = Array.from(new Set(state.entries.flatMap((e) => e.tags))).sort((a, b) => a.localeCompare(b, "ru"));
    select.textContent = "";
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "Все теги";
    select.appendChild(all);
    tags.forEach((tag) => {
      const opt = document.createElement("option");
      opt.value = tag;
      opt.textContent = tag;
      select.appendChild(opt);
    });
    if (tags.includes(state.tag)) select.value = state.tag;
    else if (state.tag) { state.tag = ""; select.value = ""; }
  }

  function entryCard(entry) {
    const card = document.createElement("article");
    card.className = "entry-card";
    card.dataset.id = entry.id;
    if (entry.id === state.editingId) card.classList.add("is-editing");

    const top = document.createElement("div");
    top.className = "entry-top";

    const dateEl = document.createElement("div");
    dateEl.className = "entry-date";
    dateEl.textContent = formatDate(entry.date);
    const weekday = document.createElement("small");
    weekday.textContent = WEEKDAYS[fromISO(entry.date).getDay()];
    dateEl.appendChild(weekday);

    const actions = document.createElement("div");
    actions.className = "entry-actions";
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "icon-btn";
    editBtn.textContent = "Изменить";
    editBtn.addEventListener("click", () => fillForm(entry));
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "icon-btn danger";
    delBtn.textContent = "Удалить";
    delBtn.addEventListener("click", () => removeEntry(entry));
    actions.append(editBtn, delBtn);

    top.append(dateEl, actions);

    const metrics = document.createElement("div");
    metrics.className = "entry-metrics";
    const metric = (label, value) => {
      const span = document.createElement("span");
      span.className = "metric";
      span.append(label + " ");
      const b = document.createElement("b");
      b.textContent = String(value);
      span.appendChild(b);
      return span;
    };
    metrics.append(metric("настроение", entry.mood), metric("энергия", entry.energy), metric("фокус", entry.focus));
    if (isNum(entry.sleep)) metrics.append(metric("сон", `${entry.sleep} ч`));

    card.append(top, metrics);

    if (entry.note) {
      const note = document.createElement("p");
      note.className = "entry-note";
      note.textContent = entry.note;
      card.appendChild(note);
    }

    if (entry.tags.length) {
      const tags = document.createElement("div");
      tags.className = "entry-tags";
      entry.tags.forEach((tag) => {
        const span = document.createElement("span");
        span.className = "tag";
        span.textContent = "#" + tag;
        tags.appendChild(span);
      });
      card.appendChild(tags);
    }

    return card;
  }

  function removeEntry(entry) {
    const ok = window.confirm(`Удалить запись за ${formatDate(entry.date)}?`);
    if (!ok) return;
    state.entries = state.entries.filter((e) => e.id !== entry.id);
    if (state.editingId === entry.id) resetForm(true);
    saveEntries();
    render();
    toast("Запись удалена");
  }

  function renderList() {
    const box = $("#entries");
    const empty = $("#empty-state");
    if (!box) return;

    const list = visibleEntries();
    box.textContent = "";
    list.forEach((entry) => box.appendChild(entryCard(entry)));

    const hasAny = state.entries.length > 0;
    if (empty) empty.hidden = hasAny;
    $("#entries-count").textContent = String(list.length);
  }

  /* ── Экспорт / импорт ───────────────────────── */

  function exportEntries() {
    if (!state.entries.length) {
      toast("Пока нечего экспортировать");
      return;
    }
    const payload = {
      app: "Нейрожурнал",
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: sortAsc(state.entries),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `neurojournal-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Экспортировано записей: ${state.entries.length}`);
  }

  async function importEntries(file) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const incoming = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.entries) ? parsed.entries : null;
      if (!incoming) throw new Error("Ожидался массив записей или объект { entries: [...] }");

      const valid = incoming.filter(isValidEntry).map(normalizeEntry);
      if (!valid.length) throw new Error("В файле не найдено корректных записей");

      let added = 0;
      let updated = 0;
      valid.forEach((entry) => {
        const existing = state.entries.find((e) => e.date === entry.date);
        if (existing) {
          Object.assign(existing, { ...entry, id: existing.id });
          updated += 1;
        } else {
          state.entries.push({ ...entry, id: entry.id || `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}` });
          added += 1;
        }
      });

      saveEntries();
      render();
      toast(`Импорт: добавлено ${added}, обновлено ${updated}`);
    } catch (err) {
      console.error(err);
      toast("Не удалось импортировать файл: " + err.message);
    }
  }

  /* ── Полная перерисовка ─────────────────────── */

  function render() {
    renderStats();
    renderTagFilter();
    renderList();
    drawChart();
    const note = $("#storage-note");
    if (note) note.textContent = storageOk ? "" : "Хранилище недоступно — записи не сохранятся";
  }

  /* ── Инициализация ──────────────────────────── */

  function init() {
    initTheme();
    state.entries = loadEntries();

    renderQuickTags();
    syncRangeOutputs();
    fields.date.value = todayISO();

    [fields.mood, fields.energy, fields.focus].forEach((input) => {
      input.addEventListener("input", syncRangeOutputs);
    });

    form.addEventListener("submit", handleSubmit);

    $("#reset-btn").addEventListener("click", () => {
      resetForm(true);
      toast("Форма очищена");
    });

    $("#theme-toggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      applyTheme(next);
      drawChart();
    });

    $("#export-btn").addEventListener("click", exportEntries);

    $("#import-input").addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (file) importEntries(file);
      event.target.value = "";
    });

    $("#search").addEventListener("input", (event) => {
      state.search = event.target.value;
      renderList();
    });

    $("#tag-filter").addEventListener("change", (event) => {
      state.tag = event.target.value;
      renderList();
    });

    $$(".segmented button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.range = Number(btn.dataset.range);
        $$(".segmented button").forEach((b) => b.classList.toggle("is-active", b === btn));
        drawChart();
      });
    });

    // Ctrl/Cmd + Enter — сохранить запись из любого поля
    document.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        form.requestSubmit();
      }
    });

    const chartWrap = $(".chart-wrap");
    if (chartWrap && "ResizeObserver" in window) {
      new ResizeObserver(() => drawChart()).observe(chartWrap);
    } else {
      window.addEventListener("resize", drawChart);
    }

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
