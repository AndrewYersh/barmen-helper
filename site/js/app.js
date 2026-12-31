/* Приложение: service worker, установка, обновление, режим связи, меню «Ещё», отправка файлов.
   Подключается после common.js и до account.js, которому нужен режим связи (window.APP). */
(function () {
  const I = window.I18N;
  const { esc, onBack } = window.BAR;

  I.add({
    ru: {
      "title.settings": "Настройки — Барная карта",
      "app.update": "Доступна новая версия приложения.", "app.update.do": "Обновить", "app.update.later": "Позже",
      "net.off": "Офлайн-режим: приложение не обращается к серверу.",
      "net.check": "Проверяем связь с сервером…",
      "net.nonet": "Нет подключения к интернету. Приложение работает с данными на устройстве.",
      "net.down": "Серверы пока недоступны. Приложение работает с данными на устройстве.",
      "net.up": "Сервер работает.",
      "net.up.else": "Сервер работает. Войти в аккаунт и открыть общую ссылку можно на сайте",
      "net.retry": "Проверить ещё раз",
    },
    en: {
      "title.settings": "Settings — Bar Map",
      "app.update": "A new version of the app is available.", "app.update.do": "Update", "app.update.later": "Later",
      "net.off": "Offline mode: the app does not contact the server.",
      "net.check": "Checking the server…",
      "net.nonet": "No internet connection. The app works with the data on this device.",
      "net.down": "The servers are currently unavailable. The app works with the data on this device.",
      "net.up": "The server is up.",
      "net.up.else": "The server is up. You can sign in and open shared links on",
      "net.retry": "Check again",
    },
  });
  const t = I.t;

  /* ---------- режим связи ---------- */
  const HOST = "bar-ideas.site", SERVER = "https://" + HOST, KEY = "bar.net";
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const local = ["localhost", "127.0.0.1"].includes(location.hostname) || location.hostname.endsWith(".localhost");
  const ls = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  /** Если режим не выбирали: офлайн. Исключения это сам сайт в браузере и те, кто вошёл в аккаунт (или чей сеанс закончился). */
  function mode() {
    const m = ls(KEY);
    if (m === "online" || m === "offline") return m;
    return (location.origin === SERVER && !standalone) || ["bar.auth", "bar.held"].some(k => (ls(k) || "null") !== "null") ? "online" : "offline";
  }
  const listeners = new Set();
  const emit = () => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });

  let state = mode() === "offline" ? "off" : "idle";   // off, idle (не проверяли), check, nonet, down, up
  let here = false;                                   // API отвечает на том же адресе, где открыто приложение
  let seq = 0;
  async function knock(base) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 7000);
    try {
      const r = await fetch(base + "/api/ping", { signal: ctl.signal, cache: "no-store", credentials: "omit" });
      return r.ok && (await r.json()).ok === true;     // страница-заглушка хостинга за сервер не сойдёт
    } catch (_) { return false; } finally { clearTimeout(timer); }
  }
  async function ping() {
    const my = ++seq;
    if (mode() === "offline") { state = "off"; here = false; emit(); return state; }
    state = "check"; emit();
    const own = local || location.origin === SERVER;   // локально бэкенд может работать рядом (python server/app.py)
    const [a, b] = await Promise.all([own ? knock(location.origin) : false, location.origin === SERVER ? false : knock(SERVER)]);
    if (my !== seq) return state;                      // режим успели переключить
    here = a;
    state = a || b ? "up" : navigator.onLine === false ? "nonet" : "down";
    emit();
    return state;
  }
  function setMode(m) {
    try { localStorage.setItem(KEY, m); } catch (_) { /* приватный режим */ }
    return ping();
  }
  window.addEventListener("online", () => { if (state !== "idle") ping(); });
  window.addEventListener("storage", e => { if (e.key === KEY) ping(); });
  const statusText = () => state === "up" && !here ? t("net.up.else") : t("net." + (state === "idle" ? "check" : state));
  /** Строка состояния с кнопкой повторной проверки. */
  const statusHTML = () => `<p class="net-status ${state}" role="status"><i></i><span>${esc(statusText())}
    ${state === "down" || state === "nonet" ? `<button type="button" class="clear-btn" data-ping>${esc(t("net.retry"))}</button>` : ""}
    ${state === "up" && !here ? `<a href="${SERVER}" target="_blank" rel="noopener">${HOST}</a>.` : ""}</span></p>`;
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-ping]")) ping(); });

  /* ---------- service worker, установка, обновление ---------- */
  const canSW = "serviceWorker" in navigator && window.isSecureContext && location.protocol.startsWith("http");
  let installEvent = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvent = e; emit(); });
  window.addEventListener("appinstalled", () => { installEvent = null; emit(); });

  let fresh = null;                                   // скачанная версия, которая ждёт включения. Пока висит уведомление, может прийти ещё одна
  function offerUpdate(worker) {
    fresh = worker;
    if (document.getElementById("appUpdate")) return;
    const el = document.createElement("div");
    el.id = "appUpdate"; el.className = "app-toast"; el.setAttribute("role", "status");
    el.innerHTML = `<span>${esc(t("app.update"))}</span><button type="button" class="btn">${esc(t("app.update.do"))}</button>
      <button type="button" class="clear-btn">${esc(t("app.update.later"))}</button>`;
    const [yes, no] = el.querySelectorAll("button");
    yes.onclick = () => {
      yes.disabled = true;
      navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
      fresh.postMessage("update");
    };
    no.onclick = () => el.remove();
    document.body.appendChild(el);
  }
  if (canSW) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(reg => {
      const watch = w => w && w.addEventListener("statechange", () => {
        if (w.state === "installed" && navigator.serviceWorker.controller) offerUpdate(w);
        if (w.state === "activated") emit();
      });
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      watch(reg.installing);
      reg.addEventListener("updatefound", () => watch(reg.installing));
    }).catch(() => { /* без кэша сайт работает как обычный */ });
  }
  // просим браузер не вычищать данные, когда на телефоне кончается место
  if (standalone && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  /** Версия, сохранённая для работы без сети, или пустая строка. */
  async function version() {
    if (!canSW) return "";
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg || !reg.active) return "";
      return ((await caches.keys()).find(k => k.startsWith("bar-app-")) || "").slice(8);
    } catch (_) { return ""; }
  }

  /* ---------- файлы ---------- */
  const touch = matchMedia("(pointer: coarse)").matches;
  /** На телефоне открывает системное «Поделиться», на компьютере скачивает файл. */
  async function sendFile(name, type, text) {
    const file = new File([text], name, { type });
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  /** Выбор файла; cb получает его текст. */
  function pickFile(accept, cb) {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = accept; inp.hidden = true;
    inp.addEventListener("change", async () => {
      const f = inp.files[0];
      inp.remove();
      if (f) cb(f.size < 5e6 ? await f.text().catch(() => "") : "");
    });
    document.body.appendChild(inp);
    inp.click();
  }

  /* ---------- телефон: меню «Ещё» ---------- */
  const moreBtn = document.querySelector(".nav-more");
  if (moreBtn) {
    const PAGES = [["builder.html", "nav.builder"], ["substitutes.html", "nav.subs"], ["settings.html", "nav.settings"]];
    const page = location.pathname.split("/").pop();
    const back = document.createElement("div"), box = document.createElement("div");
    back.className = "more-back"; box.className = "more-sheet"; box.id = "moreSheet";
    box.innerHTML = PAGES.map(([href, key]) => `<a href="${href}" ${href === page ? `class="active" aria-current="page"` : ""}>
      ${window.BAR.navIcon(href)}<span>${esc(t(key))}</span></a>`).join("");
    document.body.append(back, box);
    if (PAGES.some(([href]) => href === page)) moreBtn.classList.add("active");
    let release = null;
    const show = on => {
      if (on === box.classList.contains("open")) return;
      box.classList.toggle("open", on); back.classList.toggle("open", on);
      moreBtn.setAttribute("aria-expanded", on);
      if (on) { release = onBack(() => { release = null; show(false); }); box.querySelector("a").focus({ preventScroll: true }); }
      else if (release) { const r = release; release = null; r(); }
    };
    moreBtn.setAttribute("aria-controls", "moreSheet");
    moreBtn.setAttribute("aria-expanded", "false");
    moreBtn.addEventListener("click", () => show(!box.classList.contains("open")));
    back.addEventListener("click", () => show(false));
    document.addEventListener("keydown", e => { if (e.key === "Escape" && box.classList.contains("open")) { show(false); moreBtn.focus(); } });
  }

  /* ---------- «Наверх» на длинных страницах ---------- */
  const up = document.createElement("button");
  up.type = "button"; up.className = "to-top"; up.hidden = true; up.setAttribute("aria-label", t("top.aria"));
  up.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`;
  up.addEventListener("click", () => {
    scrollTo({ top: 0, behavior: window.BAR.smooth() });
    up.blur();
  });
  document.body.append(up);
  addEventListener("scroll", () => { up.hidden = scrollY < innerHeight * 2; }, { passive: true });

  window.APP = {
    HOST, SERVER, standalone, touch, canSW, mode, setMode, ping, statusHTML, version, sendFile, pickFile,
    get online() { return mode() === "online"; }, get state() { return state; }, get here() { return here; },
    get canInstall() { return !!installEvent; },
    async install() { const e = installEvent; installEvent = null; if (e) await e.prompt(); emit(); },
    on: f => listeners.add(f),
  };
})();
