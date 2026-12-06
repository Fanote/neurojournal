/* ─────────────────────────────────────────────
   НейроЖурнал — настройки, данные, раздел «Ещё»
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;
  const U = root.NJ.ui;

  function download(filename, text, type) {
    const blob = new Blob([text], { type: type || "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const settings = {};

  settings.render = () => {
    const s = store.settings();
    const backups = store.backups();
    const sizeKb = Math.round(store.storageSize() / 1024);
    const legacy = store.db.legacy && store.db.legacy.moodEntries;
    const children = store.listChildren({ includeArchived: true });
    const sessions = store.listSessions({});
    const subs = store.listSubscriptions();
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

    const scheduleMeta = (store.meta() || {}).schedule;

    const scheduleCard = `
        <div class="card">
          <div class="card__head">
            <span class="card__title">Расписание недели</span>
            ${scheduleMeta ? `<a class="card__link" href="#/calendar?view=week&date=${D.startOfWeek(D.todayISO())}">Открыть неделю →</a>` : ""}
          </div>
          ${
            scheduleMeta
              ? `<div class="kv">
                  <div class="kv__item"><div class="kv__label">Загружено с</div><div class="kv__value">${D.formatDateNumeric(scheduleMeta.startDate)}</div></div>
                  <div class="kv__item"><div class="kv__label">Детей в расписании</div><div class="kv__value">${scheduleMeta.children}</div></div>
                  <div class="kv__item"><div class="kv__label">Занятий в неделю</div><div class="kv__value">${scheduleMeta.sessionsPerWeek}</div></div>
                  <div class="kv__item"><div class="kv__label">Сетка</div><div class="kv__value">шаг 45 мин · занятие 40 мин</div></div>
                </div>
                <p class="muted tiny" style="margin-top:10px">
                  Занятия повторяются еженедельно. Списание из абонемента и заработок появляются только после того,
                  как занятие проведено, отменено поздно или отмечено неявкой.
                </p>
                <div class="row" style="gap:8px;margin-top:12px">
                  <a class="btn btn--soft btn--sm" href="#/calendar?view=week&date=${D.startOfWeek(D.todayISO())}">${U.icon("calendar", 15)}Открыть рабочую неделю</a>
                  <a class="btn btn--ghost btn--sm" href="#/children">Все дети</a>
                </div>`
              : `<p class="muted small" style="margin-bottom:10px">
                  Расписание ещё не загружено. Шаблон: 5 рабочих дней, 23 ребёнка, 46 занятий в неделю,
                  каждый ребёнок — отдельная карточка.
                </p>
                <button type="button" class="btn btn--primary btn--sm" data-seed>${U.icon("sparkle", 15)}Заполнить расписанием</button>`
          }
        </div>`;

    const html = `
      <div class="stack">
        ${scheduleCard}
        <div class="card">
          <div class="card__head"><span class="card__title">Параметры практики</span></div>
          <div class="form-grid form-grid--3">
            ${U.field("Заработок за занятие, ₽", `<input class="input" type="number" min="0" step="50" data-set="rate" value="${s.rate}" />`, "Начисляется за каждое списанное занятие")}
            ${U.field("Стоимость занятия по умолчанию, ₽", `<input class="input" type="number" min="0" step="50" data-set="defaultPrice" value="${s.defaultPrice}" />`, "Для новых детей")}
            ${U.field("Длительность занятия, мин", `<input class="input" type="number" min="15" max="120" step="5" data-set="sessionMinutes" value="${s.sessionMinutes}" />`)}
            ${U.field("Сетка календаря с", `<input class="input" type="number" min="0" max="23" data-set="workdayStart" value="${s.workdayStart}" />`)}
            ${U.field("Сетка календаря до", `<input class="input" type="number" min="1" max="24" data-set="workdayEnd" value="${s.workdayEnd}" />`)}
            ${U.field("Имя специалиста", `<input class="input" type="text" data-set="specialistName" value="${U.esc(s.specialistName || "")}" placeholder="Необязательно" />`)}
          </div>
          <div class="form-actions" style="margin-top:14px">
            <button type="button" class="btn btn--primary" data-save-settings>Сохранить настройки</button>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card__head"><span class="card__title">Резервное копирование</span></div>
            <p class="muted small" style="margin-bottom:12px">
              Полная копия базы: дети, абонементы, занятия, расписания. Храните файл в облаке или на компьютере.
            </p>
            <div class="row" style="gap:8px">
              <button type="button" class="btn btn--primary btn--sm" data-export>${U.icon("download", 15)}Скачать копию (JSON)</button>
              <label class="btn btn--soft btn--sm" for="import-file">${U.icon("upload", 15)}Восстановить из файла</label>
              <input id="import-file" type="file" accept="application/json,.json" hidden />
            </div>
            <hr class="hr" style="margin:14px 0" />
            <div class="row row--between" style="margin-bottom:8px">
              <span class="card__title" style="font-size:13px">Автоматические копии</span>
              <span class="muted tiny">хранятся последние 7</span>
            </div>
            ${
              backups.length
                ? `<div class="stack" style="gap:6px">${backups
                    .map(
                      (b) => `<div class="list-item" style="padding:9px 12px">
                        <span class="list-item__main">
                          <span class="list-item__title" style="font-size:13px">${new Date(b.at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                          <span class="list-item__sub">${b.children} детей · ${b.sessions} занятий · ${reasonLabel(b.reason)}</span>
                        </span>
                        <button type="button" class="btn btn--ghost btn--sm" data-restore="${b.key}">Восстановить</button>
                      </div>`,
                    )
                    .join("")}</div>`
                : `<p class="muted small">Пока нет автоматических копий.</p>`
            }
          </div>

          <div class="card">
            <div class="card__head"><span class="card__title">Данные на устройстве</span></div>
            <div class="kv" style="grid-template-columns:repeat(2,minmax(0,1fr))">
              <div class="kv__item"><div class="kv__label">Детей</div><div class="kv__value">${children.length}</div></div>
              <div class="kv__item"><div class="kv__label">Занятий</div><div class="kv__value">${sessions.length}</div></div>
              <div class="kv__item"><div class="kv__label">Абонементов</div><div class="kv__value">${subs.length}</div></div>
              <div class="kv__item"><div class="kv__label">Занято в браузере</div><div class="kv__value">${sizeKb} КБ</div></div>
            </div>
            <div class="banner banner--info" style="margin-top:12px">${U.icon("info", 18)}<div>
              Данные хранятся только на этом устройстве в браузере. Если очистить данные браузера — записи исчезнут, поэтому делайте резервные копии.
            </div></div>
            ${
              legacy && legacy.length
                ? `<div class="banner" style="margin-top:10px">${U.icon("archive", 18)}<div>
                    Сохранены данные старой версии (дневник настроения): ${legacy.length} ${D.plural(legacy.length, ["запись", "записи", "записей"])}.
                    <button type="button" class="card__link" data-legacy style="border:0;background:none;padding:0;cursor:pointer">Скачать</button>
                  </div></div>`
                : ""
            }
            <hr class="hr" style="margin:14px 0" />
            <button type="button" class="btn btn--ghost btn--sm btn--danger" data-clear>${U.icon("trash", 15)}Очистить все данные</button>
          </div>
        </div>

        <div class="card">
          <div class="card__head"><span class="card__title">Установка на телефон</span></div>
          ${
            standalone
              ? `<p class="muted small">Приложение уже установлено и открыто как отдельное приложение.</p>`
              : `<ol class="muted small" style="margin:0;padding-left:18px;display:grid;gap:4px">
                  <li><strong>iPhone / iPad:</strong> откройте сайт в Safari → «Поделиться» → «На экран „Домой“».</li>
                  <li><strong>Android / Chrome:</strong> меню браузера → «Установить приложение».</li>
                  <li><strong>Компьютер:</strong> иконка установки в адресной строке Chrome или Edge.</li>
                </ol>
                <p class="muted tiny" style="margin-top:8px">После установки приложение открывается без интернета и работает как обычное.</p>`
          }
        </div>

        <div class="card">
          <div class="card__head"><span class="card__title">О приложении</span></div>
          <div class="kv">
            <div class="kv__item"><div class="kv__label">Версия схемы данных</div><div class="kv__value">${store.SCHEMA_VERSION}</div></div>
            <div class="kv__item"><div class="kv__label">Последнее изменение</div><div class="kv__value">${store.db.updatedAt ? new Date(store.db.updatedAt).toLocaleString("ru-RU") : "—"}</div></div>
          </div>
          <p class="muted tiny" style="margin-top:10px">
            НейроЖурнал — инструмент для частной практики. Приложение не заменяет медицинскую документацию и не отправляет данные вовне.
          </p>
        </div>
      </div>`;

    function reasonLabel(reason) {
      return (
        {
          daily: "ежедневная",
          "before-import": "перед импортом",
          "before-restore": "перед восстановлением",
          "before-clear": "перед очисткой",
          "after-seed": "после заполнения",
          auto: "авто",
        }[reason] || reason
      );
    }

    return {
      title: "Настройки и данные",
      subtitle: "Параметры практики, резервные копии, установка",
      html,
      mount(el) {
        const seedBtn = el.querySelector("[data-seed]");
        if (seedBtn) {
          seedBtn.addEventListener("click", async () => {
            const ok = await U.confirm({
              title: "Заполнить расписание?",
              message:
                "Создадутся карточки детей и еженедельные занятия по шаблону. История посещений не добавляется, списаний и начислений не будет.",
              confirmLabel: "Заполнить",
            });
            if (!ok) return;
            const res = root.NJ.seed.apply();
            if (res && !res.skipped) {
              U.toast(`Готово: ${res.childrenTotal} детей, ${res.sessionsPerWeek} занятий в неделю`);
            } else {
              U.toast("Расписание уже загружено");
            }
            root.NJ.app.refresh();
          });
        }

        el.querySelector("[data-save-settings]").addEventListener("click", () => {
          const patch = {};
          el.querySelectorAll("[data-set]").forEach((input) => {
            const key = input.dataset.set;
            patch[key] = key === "specialistName" ? input.value.trim() : Number(input.value) || 0;
          });
          if (patch.workdayEnd <= patch.workdayStart) patch.workdayEnd = patch.workdayStart + 1;
          store.updateSettings(patch);
          U.toast("Настройки сохранены");
          root.NJ.app.refresh();
        });

        el.querySelector("[data-export]").addEventListener("click", () => {
          download(`neurojournal-backup-${D.todayISO()}.json`, store.exportJSON());
          U.toast("Резервная копия скачана");
        });

        el.querySelector("#import-file").addEventListener("change", async (event) => {
          const file = event.target.files && event.target.files[0];
          event.target.value = "";
          if (!file) return;
          const ok = await U.confirm({
            title: "Восстановить из копии?",
            message: `Файл <strong>${U.esc(file.name)}</strong> заменит текущие данные. Перед заменой автоматически создаётся резервная копия текущей базы.`,
            confirmLabel: "Восстановить",
            tone: "danger",
          });
          if (!ok) return;
          try {
            const text = await file.text();
            const res = store.importJSON(text);
            U.toast(`Импортировано: ${res.children} детей, ${res.sessions} занятий`);
            root.NJ.app.refresh();
          } catch (err) {
            U.toast("Ошибка импорта: " + err.message, { tone: "danger" });
          }
        });

        el.querySelectorAll("[data-restore]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const ok = await U.confirm({
              title: "Восстановить копию?",
              message: "Текущие данные заменятся содержимым этой копии. Действие можно отменить только из другой копии.",
              confirmLabel: "Восстановить",
              tone: "danger",
            });
            if (!ok) return;
            if (store.restoreBackup(btn.dataset.restore)) {
              U.toast("Данные восстановлены");
              root.NJ.app.refresh();
            } else {
              U.toast("Копия повреждена", { tone: "danger" });
            }
          });
        });

        const legacyBtn = el.querySelector("[data-legacy]");
        if (legacyBtn) {
          legacyBtn.addEventListener("click", () => {
            download(`neurojournal-legacy-mood-${D.todayISO()}.json`, JSON.stringify(store.db.legacy.moodEntries, null, 2));
            U.toast("Данные старой версии скачаны");
          });
        }

        el.querySelector("[data-clear]").addEventListener("click", async () => {
          const first = await U.confirm({
            title: "Очистить все данные?",
            message: "Будут удалены все дети, занятия, абонементы и расписания. Резервная копия создастся автоматически, но лучше скачать файл заранее.",
            confirmLabel: "Продолжить",
            tone: "danger",
          });
          if (!first) return;
          const second = await U.confirm({
            title: "Точно очистить?",
            message: "Это необратимо: база начнётся с пустого листа.",
            confirmLabel: "Да, очистить",
            tone: "danger",
          });
          if (!second) return;
          store.clearAll();
          U.toast("База очищена");
          root.NJ.app.go("home");
        });
      },
    };
  };

  /* ── «Ещё» (мобильное меню) ─────────────────── */

  const more = {};

  more.render = () => {
    const today = D.todayISO();
    const items = [
      { href: "#/subscriptions", icon: "card", title: "Абонементы", sub: "Продажи, остатки, продления" },
      { href: "#/journal", icon: "filter", title: "Журнал занятий", sub: "Все занятия и списания" },
      { href: "#/settings", icon: "settings", title: "Настройки и данные", sub: "Копии, импорт, параметры" },
    ];

    const html = `
      <div class="stack">
        <div class="card">
          <div class="card__head"><span class="card__title">Рабочие разделы</span></div>
          <div class="stack" style="gap:8px">
            ${items
              .map(
                (i) => `<a class="list-item" href="${i.href}">
                  <span class="empty__mark" style="width:36px;height:36px;margin:0">${U.icon(i.icon, 18)}</span>
                  <span class="list-item__main">
                    <span class="list-item__title">${U.esc(i.title)}</span>
                    <span class="list-item__sub">${U.esc(i.sub)}</span>
                  </span>
                  ${U.icon("chevronRight", 18)}
                </a>`,
              )
              .join("")}
          </div>
        </div>

        <div class="card">
          <div class="card__head"><span class="card__title">Коротко</span></div>
          <div class="kv">
            <div class="kv__item"><div class="kv__label">Детей</div><div class="kv__value">${store.listChildren().length}</div></div>
            <div class="kv__item"><div class="kv__label">Занятий сегодня</div><div class="kv__value">${store.sessionsForDay(today).length}</div></div>
            <div class="kv__item"><div class="kv__label">Активных абонементов</div><div class="kv__value">${store.listSubscriptions().filter((s) => store.remainingFor(s) > 0 && !s.closed).length}</div></div>
            <div class="kv__item"><div class="kv__label">Заработок за месяц</div><div class="kv__value">${D.money(
              D.sum(
                store
                  .listSessions({ from: D.startOfMonth(today), to: D.endOfMonth(today) })
                  .filter((s) => s.charged),
                (s) => s.earnings,
              ),
            )}</div></div>
          </div>
        </div>

        <p class="muted tiny" style="text-align:center">НейроЖурнал · данные хранятся на этом устройстве</p>
      </div>`;

    return { title: "Ещё", subtitle: "Дополнительные разделы", html };
  };

  root.NJ.views = root.NJ.views || {};
  root.NJ.views.settings = settings;
  root.NJ.views.more = more;
})(typeof window !== "undefined" ? window : globalThis);
