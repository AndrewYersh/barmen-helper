/* Настройки: режим связи, установка приложения, резервная копия, язык. */
(function () {
  const I = window.I18N;
  const { esc, DATA } = window.BAR;
  const A = window.ACC, P = window.APP;

  I.add({
    ru: {
      "set.net": "Связь", "set.off": "Офлайн", "set.on": "Онлайн",
      "set.off.text": "Всё хранится на этом устройстве, к серверу не обращаемся.",
      "set.on.text": "Аккаунт, синхронизация и общие ссылки через {host}.",
      "set.app": "Приложение", "set.ready": "Сохранено на устройстве, работает без сети. Версия {v}.",
      "set.notready": "Для работы без сети приложение ещё не сохранено. Откройте его один раз при подключённом интернете.",
      "set.installed": "Приложение установлено.",
      "set.install": "Установить приложение",
      "set.ios": "На iPhone и iPad: откройте эту страницу в Safari, нажмите «Поделиться» и выберите «На экран „Домой“». У приложения своё хранилище, поэтому записи из Safari перенесите резервной копией.",
      "set.other": "Чтобы установить приложение, откройте меню браузера и выберите «Установить» или «Добавить на главный экран».",
      "set.data": "Данные",
      "set.data.text": "Отметки, подборки, дневник и «Мой бар» хранятся в памяти браузера. Если очистить данные сайта или удалить приложение, они пропадут, поэтому время от времени сохраняйте копию.",
      "set.backup": "Сохранить копию", "set.restore": "Восстановить из копии", "set.coll": "Открыть файл подборки",
      "set.restored": "Копия восстановлена. Данные из неё добавлены к тем, что были на устройстве.",
      "set.badcopy": "Это не резервная копия или файл повреждён.",
      "set.lang": "Язык",
    },
    en: {
      "set.net": "Connection", "set.off": "Offline", "set.on": "Online",
      "set.off.text": "Everything is stored on this device, the server is not contacted.",
      "set.on.text": "Account, sync and shared links via {host}.",
      "set.app": "App", "set.ready": "Saved on this device, works without a connection. Version {v}.",
      "set.notready": "The app is not saved for offline use yet. Open it once while connected to the internet.",
      "set.installed": "The app is installed.",
      "set.install": "Install the app",
      "set.ios": "On iPhone and iPad: open this page in Safari, tap Share and choose “Add to Home Screen”. The app has its own storage, so move your records from Safari with a backup.",
      "set.other": "To install the app, open the browser menu and choose “Install” or “Add to Home screen”.",
      "set.data": "Data",
      "set.data.text": "Marks, collections, the diary and My bar are kept in the browser's storage. Clearing the site data or deleting the app removes them, so save a backup from time to time.",
      "set.backup": "Save a backup", "set.restore": "Restore a backup", "set.coll": "Open a collection file",
      "set.restored": "Backup restored. Its data was added to what was already on this device.",
      "set.badcopy": "This is not a backup, or the file is damaged.",
      "set.lang": "Language",
    },
  });
  const t = I.t;
  const box = document.getElementById("setBody");
  const FORMAT = "bar-map-backup";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let ver = "", done = false;

  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
  const arr = v => (Array.isArray(v) ? v.filter(x => typeof x === "string") : []);

  function backup() {
    const data = { format: FORMAT, v: 1, date: A.today(), state: A.state, recent: get("bar.recent", []), bar: get("bar.myBar", []) };
    P.sendFile(`bar-map-${A.today()}.json`, "application/json", JSON.stringify(data));
  }
  function restore(text) {
    let d;
    try { d = JSON.parse(text); } catch (_) { d = null; }
    if (!d || d.format !== FORMAT || !d.state || typeof d.state !== "object") return alert(t("set.badcopy"));
    try { A.restore(d.state, arr(d.recent)); } catch (_) { return alert(t("set.badcopy")); }
    const bar = new Set([...get("bar.myBar", []), ...arr(d.bar)].filter(x => DATA.ingredients[x]));
    try { localStorage.setItem("bar.myBar", JSON.stringify([...bar])); } catch (_) { /* приватный режим */ }
    done = true;
    render();
  }

  function render() {
    const m = P.mode();
    const opt = (v, k) => `<label class="set-opt ${m === v ? "on" : ""}"><input type="radio" name="net" value="${v}" ${m === v ? "checked" : ""}>
      <span><b>${esc(t("set." + k))}</b><small>${esc(t(`set.${k}.text`, { host: P.HOST }))}</small></span></label>`;
    const focus = document.activeElement && document.activeElement.name === "net";
    box.innerHTML = `
      <section class="set-sec"><h2>${esc(t("set.net"))}</h2>
        <div class="set-opts" role="radiogroup" aria-label="${esc(t("set.net"))}">${opt("offline", "off")}${opt("online", "on")}</div>
        ${m === "online" ? P.statusHTML() : ""}</section>
      <section class="set-sec"><h2>${esc(t("set.app"))}</h2>
        <p>${esc(ver ? t("set.ready", { v: ver }) : t("set.notready"))}</p>
        ${P.standalone ? `<p>${esc(t("set.installed"))}</p>`
          : P.canInstall ? `<button type="button" class="btn" data-install>${esc(t("set.install"))}</button>`
          : `<p>${esc(t(ios ? "set.ios" : "set.other"))}</p>`}</section>
      <section class="set-sec"><h2>${esc(t("set.data"))}</h2>
        <p>${esc(t("set.data.text"))}</p>
        ${done ? `<p class="form-ok" role="status">${esc(t("set.restored"))}</p>` : ""}
        <div class="acc-buttons"><button type="button" class="btn" data-backup>${esc(t("set.backup"))}</button>
          <button type="button" class="btn ghost" data-restore>${esc(t("set.restore"))}</button>
          <button type="button" class="btn ghost" data-collfile>${esc(t("set.coll"))}</button></div></section>
      <section class="set-sec"><h2>${esc(t("set.lang"))}</h2>
        <div class="mode-switch" role="group">${Object.entries(I.langs).map(([k, name]) =>
          `<button type="button" data-setlang="${k}" class="${k === I.lang ? "on" : ""}" aria-pressed="${k === I.lang}">${esc(name)}</button>`).join("")}</div></section>`;
    if (focus) box.querySelector("[name=net]:checked").focus();
  }

  box.addEventListener("change", e => { if (e.target.name === "net") P.setMode(e.target.value); });
  box.addEventListener("click", e => {
    const g = s => e.target.closest(s);
    let el;
    if (g("[data-install]")) return P.install();
    if (g("[data-backup]")) return backup();
    if (g("[data-restore]")) return P.pickFile(".json,application/json", restore);
    if (g("[data-collfile]")) return window.COLLFILE.pick();
    if ((el = g("[data-setlang]")) && el.dataset.setlang !== I.lang) I.setLang(el.dataset.setlang);
  });

  const refresh = () => P.version().then(v => { if (v !== ver) { ver = v; render(); } });
  P.on(() => { render(); refresh(); });
  render();
  refresh();
  if (P.online) P.ping();
})();
