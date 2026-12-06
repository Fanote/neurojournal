/* ─────────────────────────────────────────────
   НейроЖурнал — финансы
   Оплаты родителей и заработок специалиста — раздельно.
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;

  const V = {};

  let activeChartRedraw = null;
  window.addEventListener("resize", () => {
    if (activeChartRedraw) activeChartRedraw();
  });

  function resolveRange(period, params) {
    const today = D.todayISO();
    if (period === "day") return { from: today, to: today };
    if (period === "week") {
      const from = D.startOfWeek(today);
      return { from, to: D.addDays(from, 6) };
    }
    if (period === "custom") {
      const from = D.isISO(params.get("from")) ? params.get("from") : D.startOfMonth(today);
      const to = D.isISO(params.get("to")) ? params.get("to") : today;
      return from <= to ? { from, to } : { from: to, to: from };
    }
    return { from: D.startOfMonth(today), to: D.endOfMonth(today) };
  }

  function drawMonthlyChart(canvas, points) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 600;
    const height = canvas.clientHeight || 210;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const pad = { top: 14, right: 8, bottom: 26, left: 8 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;
    const max = Math.max(1, ...points.map((p) => p.value));

    const gap = Math.max(6, chartW / points.length * 0.28);
    const barW = (chartW - gap * (points.length - 1)) / points.length;

    const styles = getComputedStyle(document.documentElement);
    const accent = styles.getPropertyValue("--accent").trim() || "#6d8f86";
    const accentSoft = styles.getPropertyValue("--accent-soft").trim() || "#eaf1ef";
    const muted = styles.getPropertyValue("--muted").trim() || "#8d867e";
    const line = styles.getPropertyValue("--line").trim() || "#eae5df";

    // базовая линия
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top + chartH + 0.5);
    ctx.lineTo(width - pad.right, pad.top + chartH + 0.5);
    ctx.stroke();

    points.forEach((p, i) => {
      const x = pad.left + i * (barW + gap);
      const h = p.value > 0 ? Math.max(3, (p.value / max) * chartH) : 0;
      const y = pad.top + chartH - h;

      if (h > 0) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, h, 6);
        ctx.fill();
      } else {
        // нулевой месяц — только тонкая метка на базовой линии
        ctx.fillStyle = accentSoft;
        ctx.beginPath();
        ctx.roundRect(x, pad.top + chartH - 3, barW, 3, 2);
        ctx.fill();
      }

      // подпись месяца
      ctx.fillStyle = muted;
      ctx.font = "10px " + (styles.getPropertyValue("--font") || "system-ui, sans-serif");
      ctx.textAlign = "center";
      ctx.fillText(p.label, x + barW / 2, pad.top + chartH + 8);

      // значение
      if (p.value > 0) {
        ctx.fillStyle = "#2b2825";
        ctx.font = "10px " + (styles.getPropertyValue("--font") || "system-ui, sans-serif");
        ctx.fillText(p.value >= 1000 ? `${Math.round(p.value / 1000)}к` : String(Math.round(p.value)), x + barW / 2, y - 4);
      }
    });
  }

  V.render = (ctx) => {
    const period = ["day", "week", "month", "custom"].includes(ctx.params.get("period"))
      ? ctx.params.get("period")
      : "month";
    const childFilter = ctx.params.get("child") || "";
    const range = resolveRange(period, ctx.params);

    const children = store.listChildren();
    const inRange = (iso) => iso >= range.from && iso <= range.to;

    let sessions = store.listSessions({ from: range.from, to: range.to });
    if (childFilter) sessions = sessions.filter((s) => s.childId === childFilter);

    const charged = sessions.filter((s) => s.charged);
    const earnings = D.sum(charged, (s) => s.earnings);

    let subs = store.listSubscriptions().filter((s) => inRange(s.purchaseDate));
    if (childFilter) subs = subs.filter((s) => s.childId === childFilter);
    const paid = D.sum(subs, (s) => s.price);

    const countByStatus = (id) => sessions.filter((s) => s.status === id).length;
    const moves = D.sum(sessions, (s) => (s.moves ? s.moves.length : 0));

    const titleRange =
      range.from === range.to
        ? D.formatDateWithWeekday(range.from)
        : `${D.formatDateShort(range.from)} — ${D.formatDateShort(range.to)} ${D.fromISO(range.to).getFullYear()}`;

    // Доход по месяцам (8 месяцев)
    const monthly = [];
    for (let i = 7; i >= 0; i -= 1) {
      const anchor = D.addMonths(D.todayISO(), -i);
      const from = D.startOfMonth(anchor);
      const to = D.endOfMonth(anchor);
      const list = store.listSessions({ from, to }).filter((s) => (childFilter ? s.childId === childFilter : true));
      monthly.push({
        label: D.MONTHS_NOM[D.fromISO(anchor).getMonth()].slice(0, 3),
        value: D.sum(list.filter((s) => s.charged), (s) => s.earnings),
      });
    }

    // Заработок по детям за период
    const byChild = children
      .map((c) => ({
        child: c,
        value: D.sum(charged.filter((s) => s.childId === c.id), (s) => s.earnings),
      }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);

    const maxChild = Math.max(1, ...byChild.map((x) => x.value));

    const statusRows = [
      { id: "done", label: "Проведено", count: countByStatus("done") },
      { id: "cancelled_late", label: "Поздние отмены", count: countByStatus("cancelled_late") },
      { id: "no_show", label: "Неявки", count: countByStatus("no_show") },
      { id: "cancelled_early", label: "Отмены без списания", count: countByStatus("cancelled_early") },
    ];

    const payments = subs
      .slice(0, 40)
      .map((sub) => {
        const child = store.getChild(sub.childId);
        return `<tr>
          <td class="nowrap">${D.formatDateNumeric(sub.purchaseDate)}</td>
          <td>${U.esc(store.childName(child))}</td>
          <td class="muted">${D.lessons(sub.size)}</td>
          <td class="num">${D.money(sub.price)}</td>
        </tr>`;
      })
      .join("");

    const earningsRows = charged
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start))
      .slice(0, 40)
      .map((s) => {
        const child = store.getChild(s.childId);
        const meta = D.status(s.status);
        return `<tr>
          <td class="nowrap">${D.formatDateNumeric(s.date)}</td>
          <td>${U.esc(store.childName(child))}</td>
          <td><span class="badge badge--${meta.tone}">${U.esc(meta.short)}</span></td>
          <td class="num">${D.money(s.earnings)}</td>
        </tr>`;
      })
      .join("");

    const html = `
      <div class="toolbar">
        <div class="segmented" data-period>
          <button type="button" data-p="day" class="${period === "day" ? "is-active" : ""}">День</button>
          <button type="button" data-p="week" class="${period === "week" ? "is-active" : ""}">Неделя</button>
          <button type="button" data-p="month" class="${period === "month" ? "is-active" : ""}">Месяц</button>
          <button type="button" data-p="custom" class="${period === "custom" ? "is-active" : ""}">Период</button>
        </div>
        <select class="select" data-child-filter>
          <option value="">Все дети</option>
          ${children
            .map((c) => `<option value="${c.id}" ${c.id === childFilter ? "selected" : ""}>${U.esc(store.childName(c))}</option>`)
            .join("")}
        </select>
        <div class="grow"></div>
        <span class="muted small">${U.esc(titleRange)}</span>
      </div>

      ${
        period === "custom"
          ? `<div class="row" style="margin-bottom:14px;gap:10px">
              <label class="field" style="flex:1 1 160px">
                <span class="field__label">С даты</span>
                <input class="input" type="date" data-from value="${range.from}" />
              </label>
              <label class="field" style="flex:1 1 160px">
                <span class="field__label">По дату</span>
                <input class="input" type="date" data-to value="${range.to}" />
              </label>
              <button type="button" class="btn btn--soft" data-apply style="align-self:flex-end">Показать</button>
            </div>`
          : ""
      }

      <div class="finance-split">
        <div class="money-hero money-hero--paid">
          <span class="money-hero__label">Оплачено родителями</span>
          <span class="money-hero__value">${D.money(paid)}</span>
          <span class="money-hero__note">${subs.length} ${D.plural(subs.length, ["абонемент", "абонемента", "абонементов"])} за период — это выручка, а не заработок</span>
        </div>
        <div class="money-hero money-hero--earned">
          <span class="money-hero__label">Мой заработок</span>
          <span class="money-hero__value">${D.money(earnings)}</span>
          <span class="money-hero__note">${charged.length} ${D.plural(charged.length, ["списанное занятие", "списанных занятия", "списанных занятий"])} × ${D.money(store.rate())}</span>
        </div>
      </div>

      <div class="stat-grid" style="margin-top:14px">
        <div class="stat"><span class="stat__label">Проведено</span><span class="stat__value">${countByStatus("done")}</span></div>
        <div class="stat"><span class="stat__label">Поздние отмены</span><span class="stat__value">${countByStatus("cancelled_late")}</span><span class="stat__foot">списываются</span></div>
        <div class="stat"><span class="stat__label">Неявки</span><span class="stat__value">${countByStatus("no_show")}</span><span class="stat__foot">списываются</span></div>
        <div class="stat"><span class="stat__label">Отмены без списания</span><span class="stat__value">${countByStatus("cancelled_early")}</span><span class="stat__foot">переносов: ${moves}</span></div>
      </div>

      <div class="grid-2" style="margin-top:14px">
        <div class="card">
          <div class="card__head">
            <span class="card__title">Заработок по месяцам</span>
            <span class="muted tiny">за 8 месяцев</span>
          </div>
          <canvas class="chart" data-chart></canvas>
          <div class="chart-legend">
            <span><i style="background:var(--accent)"></i>Начислено, ₽</span>
          </div>
        </div>

        <div class="card">
          <div class="card__head">
            <span class="card__title">Посещаемость и отмены</span>
            <span class="muted tiny">${U.esc(titleRange)}</span>
          </div>
          <div class="bars">
            ${statusRows
              .map((row) => {
                const total = Math.max(1, sessions.length);
                const pct = Math.round((row.count / total) * 100);
                return `<div class="bar-row">
                  <span class="muted">${U.esc(row.label)}</span>
                  <span class="bar-row__track"><span class="bar-row__fill" style="width:${pct}%;background:var(--st-${D.STATUS[row.id].tone})"></span></span>
                  <span class="num">${row.count}</span>
                </div>`;
              })
              .join("")}
          </div>
          ${byChild.length ? `<hr class="hr" style="margin:14px 0" /><div class="card__title" style="margin-bottom:10px">Заработок по детям</div><div class="bars">${byChild
            .slice(0, 6)
            .map(
              (x) => `<div class="bar-row">
                <span class="muted">${U.esc(store.childName(x.child))}</span>
                <span class="bar-row__track"><span class="bar-row__fill" style="width:${Math.round((x.value / maxChild) * 100)}%"></span></span>
                <span class="num">${D.money(x.value)}</span>
              </div>`,
            )
            .join("")}</div>` : ""}
        </div>
      </div>

      <div class="grid-2" style="margin-top:14px">
        <div class="card">
          <div class="card__head"><span class="card__title">Оплаты родителей</span><span class="muted tiny">${D.money(paid)}</span></div>
          ${
            subs.length
              ? `<div class="table-wrap"><table class="table">
                  <thead><tr><th>Дата</th><th>Ребёнок</th><th>Абонемент</th><th class="num">Сумма</th></tr></thead>
                  <tbody>${payments}</tbody>
                </table></div>`
              : `<p class="muted small">За период оплат не было.</p>`
          }
        </div>
        <div class="card">
          <div class="card__head"><span class="card__title">Начисления</span><span class="muted tiny">${D.money(earnings)}</span></div>
          ${
            charged.length
              ? `<div class="table-wrap"><table class="table">
                  <thead><tr><th>Дата</th><th>Ребёнок</th><th>Статус</th><th class="num">Сумма</th></tr></thead>
                  <tbody>${earningsRows}</tbody>
                </table></div>`
              : `<p class="muted small">За период начислений не было.</p>`
          }
        </div>
      </div>`;

    return {
      title: "Финансы",
      subtitle: "Оплаты, заработок и статистика",
      html,
      mount(el) {
        const canvas = el.querySelector("[data-chart]");
        const redraw = () => drawMonthlyChart(canvas, monthly);
        redraw();
        // один общий обработчик на всё приложение, без накопления слушателей
        activeChartRedraw = () => {
          if (canvas && canvas.isConnected) redraw();
        };

        el.addEventListener("click", (event) => {
          const periodBtn = event.target.closest("[data-p]");
          if (periodBtn) {
            const params = new URLSearchParams();
            params.set("period", periodBtn.dataset.p);
            if (childFilter) params.set("child", childFilter);
            root.NJ.app.go(`finance?${params}`);
            return;
          }
          if (event.target.closest("[data-apply]")) {
            const from = el.querySelector("[data-from]").value;
            const to = el.querySelector("[data-to]").value;
            const params = new URLSearchParams({ period: "custom", from, to });
            if (childFilter) params.set("child", childFilter);
            root.NJ.app.go(`finance?${params}`);
          }
        });

        el.querySelector("[data-child-filter]").addEventListener("change", (event) => {
          const params = new URLSearchParams();
          params.set("period", period);
          if (period === "custom") {
            params.set("from", range.from);
            params.set("to", range.to);
          }
          if (event.target.value) params.set("child", event.target.value);
          root.NJ.app.go(`finance?${params}`);
        });
      },
    };
  };

  root.NJ.views = root.NJ.views || {};
  root.NJ.views.finance = V;
})(typeof window !== "undefined" ? window : globalThis);
