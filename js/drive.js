/* ─────────────────────────────────────────────
   НейроЖурнал — резервные копии в Google Диск
   Вход через Google OAuth (scope drive.file: приложение
   видит только файлы, созданные им самим).
   Содержимое шифруется паролем в браузере (AES-GCM),
   в Диск уходит нечитаемый контейнер.
   ───────────────────────────────────────────── */
(function (root) {
  "use strict";

  const D = root.NJ.domain;
  const store = root.NJ.store;

  const CLIENT_ID_KEY = "neurojournal.drive.clientId";
  const TOKEN_KEY = "neurojournal.drive.token";
  const SCOPE = "https://www.googleapis.com/auth/drive.file";
  const FOLDER_NAME = "НейроЖурнал";
  const FILE_PREFIX = "neurojournal-";
  const KEEP_FILES = 10;

  const Drive = {};

  let token = null;
  let tokenExpiresAt = 0;
  let gisPromise = null;

  /* ── Криптография ──────────────────────────── */

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const b64 = (bytes) => {
    let s = "";
    const arr = new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i += 1) s += String.fromCharCode(arr[i]);
    return btoa(s);
  };

  const unb64 = (str) => {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  };

  async function deriveKey(passphrase, salt, iterations) {
    const base = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: iterations || 150000, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  }

  /** Шифрует строку паролем. Возвращает JSON-контейнер. */
  async function encryptText(plain, passphrase) {
    if (!passphrase || passphrase.length < 6) throw new Error("Пароль должен быть не короче 6 символов");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(passphrase, salt);
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain));
    return JSON.stringify({
      app: "НейроЖурнал",
      v: 1,
      alg: "AES-GCM-256",
      kdf: "PBKDF2-SHA256",
      iterations: 150000,
      salt: b64(salt),
      iv: b64(iv),
      data: b64(new Uint8Array(cipher)),
    });
  }

  /** Расшифровывает контейнер. Бросает ошибку при неверном пароле. */
  async function decryptText(payload, passphrase) {
    let box;
    try {
      box = JSON.parse(payload);
    } catch {
      throw new Error("Файл повреждён или это не копия НейроЖурнала");
    }
    if (!box || !box.data) throw new Error("Файл повреждён или это не копия НейроЖурнала");
    const salt = unb64(box.salt);
    const iv = unb64(box.iv);
    const key = await deriveKey(passphrase, salt, box.iterations);
    try {
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, unb64(box.data));
      return dec.decode(plain);
    } catch {
      throw new Error("Неверный пароль или файл повреждён");
    }
  }

  /* ── Настройки подключения ─────────────────── */

  Drive.configured = () => Boolean(localStorage.getItem(CLIENT_ID_KEY));

  Drive.clientId = () => localStorage.getItem(CLIENT_ID_KEY) || "";

  Drive.setClientId = (id) => {
    const value = String(id || "").trim();
    if (value) localStorage.setItem(CLIENT_ID_KEY, value);
    else localStorage.removeItem(CLIENT_ID_KEY);
    token = null;
    tokenExpiresAt = 0;
    sessionStorage.removeItem(TOKEN_KEY);
  };

  Drive.connected = () => {
    if (token && Date.now() < tokenExpiresAt - 30000) return true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || "null");
      if (saved && saved.token && Date.now() < saved.expiresAt - 30000) {
        token = saved.token;
        tokenExpiresAt = saved.expiresAt;
        return true;
      }
    } catch {
      /* ignore */
    }
    return false;
  };

  Drive.disconnect = () => {
    if (token) {
      try {
        if (root.google && google.accounts && google.accounts.oauth2) google.accounts.oauth2.revoke(token);
      } catch {
        /* ignore */
      }
    }
    token = null;
    tokenExpiresAt = 0;
    sessionStorage.removeItem(TOKEN_KEY);
  };

  Drive.lastBackupAt = () => (store.meta().drive && store.meta().drive.lastBackupAt) || null;

  /* ── Google Identity Services ──────────────── */

  function loadGis() {
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((resolve, reject) => {
      if (root.google && root.google.accounts && root.google.accounts.oauth2) return resolve();
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Не удалось загрузить Google Identity Services"));
      document.head.appendChild(script);
    });
    return gisPromise;
  }

  /** Заранее подгружает GIS, чтобы окно входа открывалось без задержки. */
  Drive.preload = () => {
    if (Drive.configured()) loadGis().catch(() => {});
  };

  /** Запрашивает токен доступа (при необходимости — с окном входа Google). */
  Drive.connect = async () => {
    if (!Drive.configured()) throw new Error("Сначала укажите OAuth Client ID");
    await loadGis();
    if (Drive.connected()) return token;

    return new Promise((resolve, reject) => {
      let settled = false;
      const client = google.accounts.oauth2.initTokenClient({
        client_id: Drive.clientId(),
        scope: SCOPE,
        callback: (response) => {
          if (response.error) {
            settled = true;
            reject(new Error(response.error === "access_denied" ? "Доступ к Диску не выдан" : response.error));
            return;
          }
          token = response.access_token;
          tokenExpiresAt = Date.now() + (Number(response.expires_in) || 3600) * 1000;
          sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt: tokenExpiresAt }));
          settled = true;
          resolve(token);
        },
        error_callback: (err) => {
          if (settled) return;
          settled = true;
          reject(new Error(err && err.type === "popup_closed" ? "Окно входа закрыто" : "Не удалось войти в Google"));
        },
      });
      client.requestAccessToken({ prompt: "" });
    });
  };

  /* ── Drive REST ────────────────────────────── */

  async function api(path, options) {
    const opts = options || {};
    if (!Drive.connected()) await Drive.connect();
    const headers = Object.assign({}, opts.headers || {}, { Authorization: `Bearer ${token}` });
    const response = await fetch(`https://www.googleapis.com${path}`, { ...opts, headers });
    if (response.status === 401) {
      Drive.disconnect();
      const err = new Error("Сессия Google истекла — подключите Диск заново");
      err.code = 401;
      throw err;
    }
    return response;
  }

  async function jsonOf(response) {
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!response.ok) {
      const message = (data && data.error && (data.error.message || data.error)) || `Ошибка Drive (${response.status})`;
      throw new Error(String(message));
    }
    return data;
  }

  async function ensureFolder() {
    const q = `name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const list = await jsonOf(
      await api(`/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=10`),
    );
    if (list && list.files && list.files.length) return list.files[0].id;

    const created = await jsonOf(
      await api("/drive/v3/files?fields=id,name", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
      }),
    );
    return created.id;
  }

  async function uploadFile(name, content, folderId) {
    const boundary = `njboundary${Date.now()}`;
    const body =
      `--${boundary}\r\n` +
      "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
      `${JSON.stringify({ name, parents: [folderId], mimeType: "application/octet-stream" })}\r\n` +
      `--${boundary}\r\n` +
      "Content-Type: application/octet-stream\r\n\r\n" +
      `${content}\r\n` +
      `--${boundary}--`;

    const response = await api("/upload/drive/v3/files?uploadType=multipart&fields=id,name,size", {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    });
    return jsonOf(response);
  }

  Drive.listBackups = async () => {
    const q = `name contains '${FILE_PREFIX}' and trashed = false`;
    const data = await jsonOf(
      await api(
        `/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=createdTime desc&pageSize=50&fields=files(id,name,size,createdTime)`,
      ),
    );
    return (data && data.files ? data.files : []).map((file) => ({
      id: file.id,
      name: file.name,
      size: Number(file.size) || 0,
      createdAt: file.createdTime,
    }));
  };

  async function downloadFile(id) {
    const response = await api(`/drive/v3/files/${encodeURIComponent(id)}?alt=media`);
    if (!response.ok) throw new Error(`Не удалось скачать файл (${response.status})`);
    return response.text();
  }

  async function pruneOld(folderId) {
    try {
      const backups = await Drive.listBackups();
      const extra = backups.slice(KEEP_FILES);
      for (const file of extra) {
        await api(`/drive/v3/files/${encodeURIComponent(file.id)}`, { method: "DELETE" });
      }
    } catch (err) {
      console.warn("Не удалось удалить старые копии", err);
    }
  }

  Drive.backupName = () => {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
    return `${FILE_PREFIX}${D.todayISO()}-${time}.njz`;
  };

  /** Шифрует текущую базу и кладёт её в папку «НейроЖурнал» на Диске. */
  Drive.save = async (passphrase) => {
    const content = await encryptText(store.exportJSON(), passphrase);
    const folderId = await ensureFolder();
    const name = Drive.backupName();
    const file = await uploadFile(name, content, folderId);
    store.updateMeta({ drive: { lastBackupAt: D.nowISO(), lastBackupName: name, lastBackupId: file.id } });
    pruneOld(folderId);
    return { id: file.id, name, size: content.length };
  };

  /** Скачивает, расшифровывает и импортирует копию. Возвращает статистику импорта. */
  Drive.restore = async (fileId, passphrase) => {
    const payload = await downloadFile(fileId);
    const plain = await decryptText(payload, passphrase);
    const stats = store.importJSON(plain);
    store.updateMeta({ drive: { ...(store.meta().drive || {}), lastRestoreAt: D.nowISO() } });
    return stats;
  };

  Drive._crypto = { encryptText, decryptText };

  root.NJ = root.NJ || {};
  root.NJ.drive = Drive;
})(typeof window !== "undefined" ? window : globalThis);
