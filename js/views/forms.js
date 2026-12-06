/* ─────────────────────────────────────────────
   НейроЖурнал — формы и карточка занятия
   Все действия со списанием проходят через подтверждение.
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;

  const F = {};

  // какие карточки занятий уже открыты — защита от двойного открытия
  const openCards = new Set();

  const child = (id) => store.getChild(id);
  const childName = (id) => store.childName(child(id));

  const after = (message) => {
    if (message) U.toast(message);
    const app = root.NJ.app;
    if (app) app.refresh();
  };

  /* ── Тексты последствий ────────────────────── */

  function chargeConsequence(session, nextStatus) {
    const meta = D.status(nextStatus);
    const rate = store.rate();
    if (!meta.charge) {
      return {
        title: "Без списания",
        text:
          meta.id === "cancelled_early"
            ? "Отмена за 6 часов или раньше: занятие не списывается, заработок не начисляется."
            : "Занятие остаётся в плане.",
        rate: 0,
      };
    }
    const sub = store.subscriptionForDate(session.childId, session.date);
    if (!sub) {
      return {
        title: "Без абонемента",
        text: `У ребёнка нет действующего абонемента. Занятие зачтётся как «сверх абонемента», заработок ${D.money(rate)}.`,
        rate,
      };
    }
    const remaining = store.remainingFor(sub);
    const left = remaining - 1;
    return {
      title: "Списание занятия",
      text: `Спишется 1 занятие из абонемента на ${D.lessons(sub.size)} (останется ${left}), заработок ${D.money(rate)}.`,
      rate,
    };
  }

  /* ── Карточка занятия ──────────────────────── */

  F.sessionCard = (id) => {
    const session = store.getSession(id);
    if (!session) return;
    if (openCards.has(id)) return;
    openCards.add(id);
    const meta = D.displayStatus(session);
    const person = child(session.childId);
    const sub = session.subscriptionId ? store.getSubscription(session.subscriptionId) : null;
    const subNow = store.subscriptionForDate(session.childId, session.date);

    const movesHtml = session.moves && session.moves.length
      ? `<div class="banner banner--info">${U.icon("move", 18)}<div>
          <strong>Перенесено ${session.moves.length} ${D.plural(session.moves.length, ["раз", "раза", "раз"])}</strong>
          ${session.moves
            .map(
              (m) =>
                `<div class="tiny">${D.formatDateShort(m.from.date)} ${m.from.start} → ${D.formatDateShort(m.to.date)} ${m.to.start}${
                  m.comment ? ` · ${U.esc(m.comment)}` : ""
                }</div>`,
            )
            .join("")}
        </div></div>`
      : "";

    const cancelHtml =
      session.cancel && session.status !== "planned"
        ? `<div class="banner">${U.icon("info", 18)}<div>
            ${U.esc(D.status(session.status).label)}${
              session.cancel.comment ? ` · ${U.esc(session.cancel.comment)}` : ""
            }
          </div></div>`
        : "";

    const body = `
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div class="row" style="gap:12px">
          ${person ? U.avatar(person, 44) : ""}
          <div>
            <div style="font-weight:650;font-size:16px;letter-spacing:-0.01em">${U.esc(childName(session.childId))}</div>
            <div class="muted small">${U.esc(D.formatDateWithWeekday(session.date))} · ${U.esc(session.start)}–${U.esc(session.end)}</div>
          </div>
        </div>
        <span class="badge badge--${meta.tone}">${U.esc(meta.label)}</span>
      </div>

      <div class="kv">
        <div class="kv__item">
          <div class="kv__label">Списание</div>
          <div class="kv__value">${
            session.charged
              ? `Да · ${sub ? `абонемент ${sub.size} занятий` : "без абонемента"}`
              : "Нет"
          }</div>
        </div>
        <div class="kv__item">
          <div class="kv__label">Заработок</div>
          <div class="kv__value">${session.charged ? D.money(session.earnings || store.rate()) : "—"}</div>
        </div>
        <div class="kv__item">
          <div class="kv__label">Абонемент ребёнка</div>
          <div class="kv__value">${
            subNow
              ? (() => {
                  const left = store.remainingFor(subNow);
                  if (left < 0) return `закончился · ${Math.abs(left)} сверх абонемента`;
                  if (left === 0) return `закончился (${subNow.size} занятий)`;
                  return `остаток ${left} из ${subNow.size}`;
                })()
              : "нет действующего"
          }</div>
        </div>
        <div class="kv__item">
          <div class="kv__label">Источник</div>
          <div class="kv__value">${session.seriesId ? "регулярное расписание" : "разовое занятие"}</div>
        </div>
        ${session.note ? `<div class="kv__item" style="grid-column:1/-1"><div class="kv__label">Комментарий</div><div class="kv__value">${U.esc(session.note)}</div></div>` : ""}
      </div>

      ${movesHtml}
      ${cancelHtml}

      <div class="row" style="gap:6px;flex-wrap:wrap">
        <button type="button" class="btn btn--soft btn--sm" data-act="edit">${U.icon("edit", 15)}Изменить</button>
        <button type="button" class="btn btn--ghost btn--sm btn--danger" data-act="delete">${U.icon("trash", 15)}Удалить</button>
      </div>`;

    const isPlanned = session.status === "planned";
    const actions = [];
    if (isPlanned) {
      actions.push({
        label: "Отметить проведённым",
        variant: "primary",
        onClick: ({ close }) => {
          close();
          F.markDone(session.id);
        },
      });
      actions.push({
        label: "Перенести",
        variant: "soft",
        onClick: ({ close }) => {
          close();
          F.moveSession(session.id);
        },
      });
      actions.push({
        label: "Отменить",
        variant: "soft btn--danger",
        onClick: ({ close }) => {
          close();
          F.cancelSession(session.id);
        },
      });
    } else {
      actions.push({
        label: "Вернуть в план",
        variant: "soft",
        onClick: ({ close }) => {
          close();
          F.confirmStatus(session.id, "planned");
        },
      });
    }

    const modal = U.modal({
      title: "Занятие",
      subtitle: childName(session.childId),
      body,
      actions,
      size: "md",
      onClose: () => openCards.delete(id),
    });
    modal.panel.setAttribute("data-card", id);

    modal.body.querySelector('[data-act="edit"]').addEventListener("click", () => {
      modal.close();
      F.sessionForm({ id: session.id });
    });

    modal.body.querySelector('[data-act="delete"]').addEventListener("click", async () => {
      const ok = await U.confirm({
        title: "Удалить занятие?",
        message: `Занятие ${U.esc(childName(session.childId))} от ${D.formatDateShort(session.date)} ${session.start} исчезнет из календаря и истории. Списание будет снято.`,
        confirmLabel: "Удалить",
        tone: "danger",
      });
      if (!ok) return;
      const removed = store.removeSession(session.id);
      modal.close();
      U.toast("Занятие удалено", {
        action: {
          label: "Отменить",
          onClick: () => {
            store.restoreSession(removed);
            after("Занятие восстановлено");
          },
        },
      });
      after();
    });
  };

  /* ── Отметка «проведено» ───────────────────── */

  F.markDone = (sessionId) => {
    const session = store.getSession(sessionId);
    if (!session) return;
    const effect = chargeConsequence(session, "done");
    U.confirm({
      title: "Отметить проведённым?",
      message: `${U.esc(childName(session.childId))} · ${D.formatDateShort(session.date)} в ${session.start}.<br><br>
        <strong>${U.esc(effect.title)}:</strong> ${U.esc(effect.text)}`,
      confirmLabel: "Проведено",
    }).then((ok) => {
      if (!ok) return;
      store.setStatus(sessionId, "done");
      after("Занятие проведено");
    });
  };

  /* ── Смена статуса с подтверждением ────────── */

  F.confirmStatus = (sessionId, statusId) => {
    const session = store.getSession(sessionId);
    if (!session) return;
    const effect = chargeConsequence(session, statusId);
    U.confirm({
      title: `Статус: ${D.status(statusId).label}?`,
      message: `${U.esc(childName(session.childId))} · ${D.formatDateShort(session.date)} в ${session.start}.<br><br>
        <strong>${U.esc(effect.title)}:</strong> ${U.esc(effect.text)}`,
      confirmLabel: "Подтвердить",
    }).then((ok) => {
      if (!ok) return;
      store.setStatus(sessionId, statusId);
      after("Статус обновлён");
    });
  };

  /* ── Отмена с выбором варианта предупреждения ── */

  F.cancelSession = (sessionId) => {
    const session = store.getSession(sessionId);
    if (!session) return;

    const options = [
      { id: "early", title: "Предупредили за 6 часов или раньше", note: "Занятие не списывается, заработка нет" },
      { id: "late", title: "Предупредили менее чем за 6 часов", note: `Списывается занятие, заработок ${D.money(store.rate())}` },
      { id: "no_show", title: "Не предупредили, ребёнок не пришёл", note: `Списывается занятие, заработок ${D.money(store.rate())}` },
    ];

    const body = `
      <div class="banner">${U.icon("info", 18)}<div>${U.esc(childName(session.childId))} · ${U.esc(D.formatDateWithWeekday(session.date))} в ${U.esc(session.start)}</div></div>
      <div class="stack" style="gap:8px">
        ${options
          .map(
            (opt, i) => `
          <label class="list-item" style="cursor:pointer;align-items:flex-start">
            <input type="radio" name="cancel-mode" value="${opt.id}" ${i === 0 ? "checked" : ""} style="margin-top:3px" />
            <span class="list-item__main">
              <span class="list-item__title" style="font-weight:550;display:block">${U.esc(opt.title)}</span>
              <span class="list-item__sub">${U.esc(opt.note)}</span>
            </span>
          </label>`,
          )
          .join("")}
      </div>
      <label class="field">
        <span class="field__label">Комментарий (необязательно)</span>
        <input class="input" type="text" data-cancel-comment placeholder="Например: болеет, уехали в поездку" />
      </label>`;

    const modal = U.modal({
      title: "Отменить занятие",
      subtitle: "Выберите, как предупредили",
      body,
      actions: [
        { label: "Назад", variant: "ghost", onClick: ({ close }) => close() },
        {
          label: "Отменить занятие",
          variant: "primary btn--danger",
          onClick: ({ close }) => {
            const picked = modal.body.querySelector('input[name="cancel-mode"]:checked');
            const mode = picked ? picked.value : "early";
            const comment = modal.body.querySelector("[data-cancel-comment]").value.trim();
            const statusId = D.CANCEL_MODES[mode].status;
            const effect = chargeConsequence(session, statusId);
            close();
            U.confirm({
              title: "Подтвердить отмену?",
              message: `${U.esc(D.status(statusId).label)}.<br><br><strong>${U.esc(effect.title)}:</strong> ${U.esc(effect.text)}`,
              confirmLabel: "Подтвердить",
              tone: effect.rate > 0 ? "danger" : undefined,
            }).then((ok) => {
              if (!ok) return;
              store.setStatus(sessionId, statusId, { cancelMode: mode, comment });
              after("Занятие отменено");
            });
          },
        },
      ],
    });

    return modal;
  };

  /* ── Перенос ───────────────────────────────── */

  F.moveSession = (sessionId) => {
    const session = store.getSession(sessionId);
    if (!session) return;

    const body = `
      <div class="banner banner--info">${U.icon("move", 18)}<div>
        Сейчас: <strong>${U.esc(D.formatDateWithWeekday(session.date))}, ${U.esc(session.start)}–${U.esc(session.end)}</strong>.
        Перенос не списывает занятие и не начисляет заработок.
      </div></div>
      <div class="form-grid">
        ${U.field("Новая дата", `<input class="input" type="date" data-move-date value="${session.date}" />`)}
        ${U.field("Новое время", `<input class="input" type="time" data-move-start value="${session.start}" step="300" />`)}
      </div>
      <label class="field">
        <span class="field__label">Комментарий (необязательно)</span>
        <input class="input" type="text" data-move-comment placeholder="Причина переноса" />
      </label>`;

    const modal = U.modal({
      title: "Перенести занятие",
      subtitle: childName(session.childId),
      body,
      actions: [
        { label: "Отмена", variant: "ghost", onClick: ({ close }) => close() },
        {
          label: "Перенести",
          variant: "primary",
          onClick: ({ close }) => {
            const date = modal.body.querySelector("[data-move-date]").value;
            const start = modal.body.querySelector("[data-move-start]").value;
            const comment = modal.body.querySelector("[data-move-comment]").value.trim();
            if (!D.isISO(date) || !start) {
              U.toast("Укажите дату и время", { tone: "warn" });
              return;
            }
            if (date === session.date && start === session.start) {
              U.toast("Это же время — ничего не меняется", { tone: "warn" });
              return;
            }
            const clash = store
              .listSessions({ from: date, to: date })
              .find((s) => s.id !== session.id && s.start === start);
            const probe = () => {
              const res = store.moveSession(session.id, { date, start, comment });
              if (!res.ok) {
                U.toast(res.error, { tone: "danger" });
                return;
              }
              close();
              after(`Перенесено на ${D.formatDateShort(date)} ${start}`);
            };
            if (clash) {
              close();
              U.confirm({
                title: "Время занято",
                message: `На ${D.formatDateShort(date)} в ${start} уже стоит ${U.esc(childName(clash.childId))}. Всё равно перенести?`,
                confirmLabel: "Перенести",
              }).then((ok) => ok && probe());
            } else {
              probe();
            }
          },
        },
      ],
    });

    return modal;
  };

  /* ── Форма занятия ─────────────────────────── */

  F.sessionForm = (options) => {
    const opts = options || {};
    const existing = opts.id ? store.getSession(opts.id) : null;
    const preset = opts.defaults || {};
    const children = store.listChildren();

    if (!children.length) {
      U.toast("Сначала добавьте ребёнка", { tone: "warn" });
      root.NJ.app.go("children");
      return;
    }

    const childId = existing ? existing.childId : preset.childId || children[0].id;
    const date = existing ? existing.date : preset.date || D.todayISO();
    const start = existing ? existing.start : preset.start || "15:00";
    const duration = existing
      ? D.durationBetween(existing.start, existing.end)
      : store.settings().sessionMinutes;

    const childOptions = children
      .map((c) => `<option value="${c.id}" ${c.id === childId ? "selected" : ""}>${U.esc(store.childName(c))}</option>`)
      .join("");

    const body = `
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Ребёнок</span>
          <select class="select" data-f-child>${childOptions}</select>
        </label>
        ${U.field("Дата", `<input class="input" type="date" data-f-date value="${date}" />`)}
        ${U.field("Начало", `<input class="input" type="time" data-f-start value="${start}" step="300" />`)}
        ${U.field(
          "Длительность",
          `<select class="select" data-f-duration>
            ${[30, 40, 45, 50, 60]
              .map((m) => `<option value="${m}" ${m === duration ? "selected" : ""}>${m} минут</option>`)
              .join("")}
          </select>`,
        )}
        <label class="field field--full">
          <span class="field__label">Комментарий</span>
          <textarea class="textarea" data-f-note placeholder="Тема занятия, наблюдения, договорённости">${U.esc(existing ? existing.note : preset.note || "")}</textarea>
        </label>
      </div>

      ${
        existing
          ? ""
          : `<div class="card card--flat" style="background:var(--surface-2);padding:14px">
              <label class="row" style="gap:8px;cursor:pointer">
                <input type="checkbox" data-f-repeat />
                <span style="font-weight:550">Повторять каждую неделю</span>
              </label>
              <div data-repeat-fields hidden style="margin-top:12px;display:grid;gap:12px">
                <div class="field">
                  <span class="field__label">Дни недели</span>
                  <div class="row" style="gap:6px" data-weekdays>
                    ${D.WEEKDAYS_SHORT.map(
                      (label, i) =>
                        `<label class="chip" style="cursor:pointer"><input type="checkbox" value="${i + 1}" />${label}</label>`,
                    ).join("")}
                  </div>
                </div>
                <div class="form-grid">
                  ${U.field("Повторять с", `<input class="input" type="date" data-f-repeat-from value="${date}" />`)}
                  ${U.field("Повторять до", `<input class="input" type="date" data-f-repeat-to />`)}
                </div>
                <p class="field__hint">Занятия создадутся на 3 месяца вперёд. Повторная генерация не создаёт дублей.</p>
              </div>
            </div>`
      }

      <div data-preview class="banner">${U.icon("info", 18)}<div data-preview-text></div></div>`;

    const modal = U.modal({
      title: existing ? "Изменить занятие" : "Новое занятие",
      subtitle: existing ? childName(existing.childId) : "Запись в расписание",
      body,
      size: "md",
      actions: [
        { label: "Отмена", variant: "ghost", onClick: ({ close }) => close() },
        {
          label: existing ? "Сохранить" : "Добавить",
          variant: "primary",
          onClick: () => submit(),
        },
      ],
    });

    const q = (sel) => modal.body.querySelector(sel);
    const repeatBox = q("[data-f-repeat]");
    const repeatFields = q("[data-repeat-fields]");
    const previewText = q("[data-preview-text]");

    function updatePreview() {
      const selectedChild = q("[data-f-child]").value;
      const d = q("[data-f-date]").value;
      const st = q("[data-f-start]").value;
      if (!d || !st) {
        previewText.textContent = "Укажите дату и время.";
        return;
      }
      const sub = store.subscriptionForDate(selectedChild, d);
      previewText.textContent = sub
        ? `Действует абонемент: остаток ${store.remainingFor(sub)} из ${sub.size}. Списание произойдёт только после проведения занятия.`
        : "Действующего абонемента нет — при проведении занятие зачтётся как «сверх абонемента».";
    }

    if (repeatBox) {
      const syncRepeat = () => {
        repeatFields.hidden = !repeatBox.checked;
        if (!repeatBox.checked) return;
        const box = q("[data-weekdays]");
        const already = box.querySelector("input:checked");
        if (!already) {
          const input = box.querySelector(`input[value="${D.isoWeekday(q("[data-f-date]").value || date)}"]`);
          if (input) input.checked = true;
        }
      };
      repeatBox.addEventListener("change", syncRepeat);
      if (preset.repeat) {
        repeatBox.checked = true;
        syncRepeat();
      }
    }

    ["[data-f-child]", "[data-f-date]", "[data-f-start]"].forEach((sel) => {
      const el = q(sel);
      if (el) el.addEventListener("change", updatePreview);
    });
    updatePreview();

    function submit() {
      const selectedChild = q("[data-f-child]").value;
      const d = q("[data-f-date]").value;
      const st = q("[data-f-start]").value;
      const dur = Number(q("[data-f-duration]").value) || 40;
      const note = q("[data-f-note]").value.trim();

      if (!D.isISO(d)) {
        U.toast("Укажите дату", { tone: "warn" });
        return;
      }

      if (existing) {
        store.updateSession(existing.id, { childId: selectedChild, date: d, start: st, duration: dur, note });
        modal.close();
        after("Занятие обновлено");
        return;
      }

      const repeat = repeatBox && repeatBox.checked;
      if (repeat) {
        const weekdays = Array.from(q("[data-weekdays]").querySelectorAll("input:checked")).map((i) => Number(i.value));
        if (!weekdays.length) {
          U.toast("Выберите хотя бы один день недели", { tone: "warn" });
          return;
        }
        const startDate = q("[data-f-repeat-from]").value || d;
        const endDate = q("[data-f-repeat-to]").value || "";
        const res = store.saveSeries({
          childId: selectedChild,
          weekdays,
          startDate,
          endDate,
          start: st,
          duration: dur,
          note,
        });
        modal.close();
        after(
          res
            ? `Создано ${res.created} ${D.plural(res.created, ["занятие", "занятия", "занятий"])} по расписанию`
            : "Не удалось создать расписание",
        );
        return;
      }

      store.createSession({ childId: selectedChild, date: d, start: st, end: D.sessionEnd(st, dur), note });
      modal.close();
      after("Занятие добавлено");
    }

    return modal;
  };

  /* ── Форма ребёнка ─────────────────────────── */

  F.childForm = (id) => {
    const existing = id ? store.getChild(id) : null;
    const c = existing || {};
    const defaults = store.settings();

    const body = `
      <div class="form-grid">
        ${U.field("Имя", `<input class="input" type="text" data-c-first value="${U.esc(c.firstName || "")}" placeholder="Аня" />`)}
        ${U.field("Фамилия", `<input class="input" type="text" data-c-last value="${U.esc(c.lastName || "")}" placeholder="Иванова" />`)}
        ${U.field("Дата рождения", `<input class="input" type="date" data-c-birth value="${c.birthDate || ""}" />`)}
        ${U.field("Начало занятий", `<input class="input" type="date" data-c-start value="${c.startDate || D.todayISO()}" />`)}
        ${U.field("Имя родителя", `<input class="input" type="text" data-c-parent value="${U.esc(c.parentName || "")}" placeholder="Мария" />`)}
        ${U.field("Телефон родителя", `<input class="input" type="tel" data-c-phone value="${U.esc(c.parentPhone || "")}" placeholder="+7 900 000-00-00" />`)}
        ${U.field(
          "Стоимость занятия, ₽",
          `<input class="input" type="number" min="0" step="50" data-c-price value="${c.price ?? ""}" placeholder="${defaults.defaultPrice}" />`,
          `Оставьте пустым — будет ${D.money(defaults.defaultPrice)}`,
        )}
        <label class="field field--full">
          <span class="field__label">Комментарии специалиста</span>
          <textarea class="textarea" data-c-notes placeholder="Особенности, цели, что важно помнить">${U.esc(c.notes || "")}</textarea>
        </label>
      </div>`;

    const modal = U.modal({
      title: existing ? "Карточка ребёнка" : "Новый ребёнок",
      subtitle: existing ? "Измените данные и сохраните" : "Добавьте в список практики",
      body,
      size: "lg",
      actions: [
        { label: "Отмена", variant: "ghost", onClick: ({ close }) => close() },
        {
          label: existing ? "Сохранить" : "Добавить",
          variant: "primary",
          onClick: () => {
            const first = modal.body.querySelector("[data-c-first]").value.trim();
            if (!first) {
              U.toast("Укажите имя", { tone: "warn" });
              return;
            }
            const priceRaw = modal.body.querySelector("[data-c-price]").value;
            const payload = {
              firstName: first,
              lastName: modal.body.querySelector("[data-c-last]").value.trim(),
              birthDate: modal.body.querySelector("[data-c-birth]").value,
              startDate: modal.body.querySelector("[data-c-start]").value,
              parentName: modal.body.querySelector("[data-c-parent]").value.trim(),
              parentPhone: modal.body.querySelector("[data-c-phone]").value.trim(),
              price: priceRaw === "" ? null : Number(priceRaw),
              notes: modal.body.querySelector("[data-c-notes]").value.trim(),
            };
            if (existing) {
              store.saveChild({ ...payload, id: existing.id });
              modal.close();
              after("Данные сохранены");
            } else {
              const created = store.saveChild(payload);
              modal.close();
              after("Ребёнок добавлен");
              if (created) root.NJ.app.go(`child/${created.id}`);
            }
          },
        },
      ],
    });

    return modal;
  };

  /* ── Форма абонемента ──────────────────────── */

  F.subscriptionForm = (options) => {
    const opts = options || {};
    const existing = opts.id ? store.getSubscription(opts.id) : null;
    const children = store.listChildren();
    if (!children.length) {
      U.toast("Сначала добавьте ребёнка", { tone: "warn" });
      root.NJ.app.go("children");
      return;
    }

    const childId = existing ? existing.childId : opts.childId || children[0].id;
    const person = child(childId);
    const settings = store.settings();
    const unitPrice = person && person.price ? person.price : settings.defaultPrice;

    const childOptions = children
      .map((c) => `<option value="${c.id}" ${c.id === childId ? "selected" : ""}>${U.esc(store.childName(c))}</option>`)
      .join("");

    const body = `
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Ребёнок</span>
          <select class="select" data-s-child>${childOptions}</select>
        </label>
        <label class="field field--full">
          <span class="field__label">Количество занятий</span>
          <div class="segmented" data-sizes>
            ${D.SUBSCRIPTION_SIZES.map(
              (size) =>
                `<button type="button" data-size="${size}" class="${(existing ? existing.size : 8) === size ? "is-active" : ""}">${size} занятий</button>`,
            ).join("")}
          </div>
        </label>
        ${U.field("Стоимость, ₽", `<input class="input" type="number" min="0" step="100" data-s-price value="${existing ? existing.price : unitPrice * 8}" />`)}
        ${U.field("Дата покупки", `<input class="input" type="date" data-s-purchase value="${existing ? existing.purchaseDate : D.todayISO()}" />`)}
        ${U.field("Начало действия", `<input class="input" type="date" data-s-start value="${existing ? existing.startDate : D.todayISO()}" />`)}
        ${U.field("Действует до (необязательно)", `<input class="input" type="date" data-s-end value="${existing ? existing.endDate || "" : ""}" />`)}
        <label class="field field--full">
          <span class="field__label">Комментарий</span>
          <input class="input" type="text" data-s-comment value="${U.esc(existing ? existing.comment : "")}" placeholder="Например: оплата наличными" />
        </label>
      </div>
      <div class="banner" data-s-hint></div>`;

    const modal = U.modal({
      title: existing ? "Изменить абонемент" : "Новый абонемент",
      subtitle: existing ? "Проверьте данные" : "Новая запись, история сохранится",
      body,
      size: "md",
      actions: [
        { label: "Отмена", variant: "ghost", onClick: ({ close }) => close() },
        {
          label: existing ? "Сохранить" : "Оформить",
          variant: "primary",
          onClick: () => submit(),
        },
      ],
    });

    let size = existing ? existing.size : 8;

    function syncPrice(silent) {
      const personNow = child(modal.body.querySelector("[data-s-child]").value);
      const unit = personNow && personNow.price ? personNow.price : settings.defaultPrice;
      const priceInput = modal.body.querySelector("[data-s-price]");
      if (!silent || !priceInput.dataset.touched) priceInput.value = unit * size;
      const total = Number(priceInput.value) || 0;
      modal.body.querySelector("[data-s-hint]").innerHTML = `${U.icon("info", 18)}<div>
        ${U.esc(D.lessons(size))} · ${D.money(total)} · ${D.money(Math.round(total / size))} за занятие.
        ${existing ? "" : "Первоначальный остаток — весь абонемент."}
      </div>`;
    }

    modal.body.querySelectorAll("[data-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        size = Number(btn.dataset.size);
        modal.body.querySelectorAll("[data-size]").forEach((b) => b.classList.toggle("is-active", b === btn));
        const priceInput = modal.body.querySelector("[data-s-price]");
        priceInput.dataset.touched = "";
        syncPrice(false);
      });
    });

    const priceInput = modal.body.querySelector("[data-s-price]");
    priceInput.addEventListener("input", () => {
      priceInput.dataset.touched = "1";
      syncPrice(true);
    });
    // при редактировании сохраняем уже указанную стоимость
    if (existing) priceInput.dataset.touched = "1";
    modal.body.querySelector("[data-s-child]").addEventListener("change", () => {
      priceInput.dataset.touched = "";
      syncPrice(false);
    });

    syncPrice(true);

    function submit() {
      const payload = {
        childId: modal.body.querySelector("[data-s-child]").value,
        size,
        price: Number(modal.body.querySelector("[data-s-price]").value) || 0,
        purchaseDate: modal.body.querySelector("[data-s-purchase]").value || D.todayISO(),
        startDate: modal.body.querySelector("[data-s-start]").value || D.todayISO(),
        endDate: modal.body.querySelector("[data-s-end]").value || "",
        comment: modal.body.querySelector("[data-s-comment]").value.trim(),
      };
      if (existing) {
        store.saveSubscription({ ...payload, id: existing.id });
        modal.close();
        after("Абонемент обновлён");
      } else {
        store.saveSubscription(payload);
        modal.close();
        after(`Абонемент на ${D.lessons(size)} оформлен`);
      }
    }

    return modal;
  };

  root.NJ.forms = F;
})(typeof window !== "undefined" ? window : globalThis);
