/* Кабинет: вкладки «Отметки», «Подборки», «Недавние», «Аккаунт». Данные — из account.js (window.ACC). */
(function () {
  const I = window.I18N;
  const { DATA, byId, esc, cut, norm, title, openCocktail, readHash, writeHash, plural, L } = window.BAR;
  const A = window.ACC, P = window.APP, F = window.COLLFILE, R = window.RECIPES;
  const $ = id => document.getElementById(id);

  I.add({
    ru: {
      "cab.sub.guest": "Вы не вошли, поэтому все записи хранятся только на этом устройстве.",
      "cab.sub.in": "Вы вошли как {login}. Всё сохраняется в аккаунте и доступно на других устройствах.",
      "cab.tab.marks": "Отметки", "cab.tab.colls": "Подборки", "cab.tab.recent": "Недавние", "cab.tab.account": "Аккаунт",
      "cab.empty.list": "Здесь пока пусто",
      "cab.empty.list.text": "Нажмите сердечко на карточке коктейля или «В список…» в его окне.",
      "cab.recipes": "Мои версии", "cab.recipes.empty": "Своих версий пока нет",
      "cab.recipes.text": "Откройте коктейль и нажмите «Своя версия», чтобы сохранить рецепт со своими пропорциями и заменами.",
      "cab.rm": "убрать", "cab.rename": "Переименовать", "cab.delete": "Удалить",
      "cab.del.list": "Удалить категорию «{name}»? Коктейли из неё не пропадут из других списков.",
      "cab.del.coll": "Удалить подборку «{name}»?", "cab.del.shared": "Удалить подборку «{name}»? Ссылка на неё перестанет работать.",
      "cab.newlist": "Новая категория", "cab.newcoll": "Новая подборка",
      "cab.newcoll.ph": "Например: «На летнюю вечеринку»",
      "cab.colls.empty": "Подборок пока нет", "cab.colls.empty.text": "Соберите коктейли к поводу и поделитесь с друзьями или откройте файл подборки, который прислали вам.",
      "cab.back": "← Все подборки", "cab.coll.title": "Название", "cab.coll.desc": "Описание",
      "cab.coll.desc.ph": "Пара слов о подборке — их увидит получатель",
      "cab.coll.q": "Поиск в подборке и добавление коктейлей", "cab.coll.q.ph": "Найти в подборке или добавить…",
      "cab.coll.add": "Добавить в подборку", "cab.coll.found": "найдено {n} из {all}",
      "cab.coll.nohit": "В подборке такого коктейля нет.", "cab.coll.nohit.add": "В подборке такого коктейля нет, но его можно добавить.",
      "cab.coll.empty": "В подборке пока нет коктейлей — найдите их поиском выше или через «В список…» в окне коктейля.",
      "cab.share": "Поделиться ссылкой", "cab.share.off": "Закрыть ссылку", "cab.copy": "Копировать", "cab.copied": "Скопировано",
      "cab.share.on": "Подборка открыта по ссылке. Кто её получит, увидит коктейли и сможет сохранить копию себе.",
      "cab.share.guest": "Чтобы делиться ссылками, войдите в аккаунт.", "cab.share.login": "Войти",
      "cab.file": "Отправить файлом", "cab.file.get": "Скачать файл", "cab.share.send": "Отправить ссылку",
      "cab.file.text": "В файле все рецепты подборки. Он откроется в любом браузере, а в приложении его можно сохранить себе.",
      "cab.gate.off": "Включён офлайн-режим, всё хранится на этом устройстве. Чтобы войти в аккаунт, включите в настройках онлайн-режим.",
      "cab.gate.set": "Открыть настройки",
      "cab.out.lost": "Есть изменения, которых ещё нет на сервере. Если выйти сейчас, они пропадут. Выйти?",
      "cab.shared": "по ссылке",
      "cab.notes": "Показывать мои заметки", "cab.notes.n": "заметок в подборке: {n}",
      "cab.notes.on": "Получатель увидит ваши заметки к коктейлям этой подборки. Дневник и оценки видите только вы.",
      "cab.notes.off": "Ваши заметки получатель не увидит.",
      "cab.recent.text": "Недавно открытые коктейли: {n}. История хранится только в этом браузере.",
      "cab.recent.clear": "Очистить историю", "cab.recent.empty": "Вы ещё не открывали коктейли",
      "cab.recent.empty.text": "Откройте любой рецепт в поиске — он появится здесь.",
      "cab.acc.login": "Логин", "cab.acc.created": "Аккаунт создан",
      "cab.acc.sync": "Синхронизация", "cab.acc.sync.ok": "всё сохранено", "cab.acc.sync.wait": "сохраняем…", "cab.acc.sync.bad": "не сохранено",
      "cab.held.rm": "Удалить с этого устройства", "cab.held.ask": "Удалить с этого устройства все данные аккаунта {login}? Изменения, которых нет на сервере, пропадут.",
      "err.too_large": "Данных в аккаунте больше 512 КБ, поэтому последние изменения сохранены только на этом устройстве. Сократите длинные заметки или удалите лишние версии рецептов.",
      "err.rejected": "Сервер не принял последние изменения. Они сохранены только на этом устройстве.",
      "cab.acc.sessions": "Активные сессии", "cab.acc.this": "это устройство", "cab.acc.end": "завершить",
      "cab.acc.seen": "активность {d}", "cab.acc.endothers": "Выйти на других устройствах", "cab.acc.logout": "Выйти",
      "cab.acc.offline": "Сервер сейчас недоступен, поэтому показываем данные из браузера.",
      "cab.acc.netoff": "Включён офлайн-режим. Изменения отправятся в аккаунт, когда вы включите онлайн-режим в настройках.", "cab.acc.sync.off": "отправим позже",
      "cab.pw.change": "Сменить пароль", "cab.pw.title": "Смена пароля",
      "cab.pw.old": "Текущий пароль", "cab.pw.new": "Новый пароль", "cab.pw.new2": "Новый пароль ещё раз",
      "cab.pw.submit": "Сохранить пароль", "cab.pw.cancel": "Отмена",
      "cab.pw.hint": "Не короче 8 символов. После смены вы останетесь в аккаунте только на этом устройстве.",
      "cab.pw.done": "Пароль изменён. На других устройствах нужно войти заново.",
      "err.bad_old_password": "Текущий пароль указан неверно.",
      "err.same_password": "Новый пароль совпадает с текущим.",
      "cab.in.title": "Вход", "cab.reg.title": "Регистрация",
      "cab.in.login": "Логин", "cab.in.password": "Пароль", "cab.in.password2": "Пароль ещё раз",
      "cab.in.submit": "Войти", "cab.reg.submit": "Создать аккаунт",
      "cab.in.hint": "Латинские буквы, цифры, точка, дефис и подчёркивание — от 3 до 32 символов.",
      "cab.in.pwhint": "Не короче 8 символов. Восстановления пароля пока нет — запишите его.",
      "cab.in.merge": "Отметки, подборки, дневник, бар и рецепты из этого браузера перенесутся в аккаунт.",
      "cab.in.working": "Проверяем, что вы не робот…",
      "err.bad_login": "Логин: от 3 до 32 символов — латиница, цифры, «.», «-», «_».",
      "err.bad_password": "Пароль должен быть от 8 до 128 символов.",
      "err.mismatch": "Пароли не совпадают.",
      "err.login_taken": "Такой логин уже занят.",
      "err.bad_credentials": "Неверный логин или пароль.",
      "err.too_many_requests": "Слишком много запросов. Подождите минуту.", "err.wait": "Слишком много попыток. Попробуйте через {n} {word}.",
      "err.too_many_attempts": "Слишком много неудачных попыток. Попробуйте через 15 минут.",
      "err.not_synced": "Последние изменения ещё не дошли до сервера. Подождите несколько секунд и попробуйте снова.", "err.offline": "Нет связи с сервером.",
      "err.generic": "Что-то пошло не так. Попробуйте ещё раз.",
    },
    en: {
      "cab.sub.guest": "You are not signed in, so all your records are stored on this device only.",
      "cab.sub.in": "Signed in as {login}. Everything is saved to your account and available on other devices.",
      "cab.tab.marks": "Marks", "cab.tab.colls": "Collections", "cab.tab.recent": "Recent", "cab.tab.account": "Account",
      "cab.recipes": "My versions", "cab.recipes.empty": "No versions of your own yet",
      "cab.recipes.text": "Open a cocktail and press “My version” to save the recipe with your own amounts and swaps.",
      "cab.empty.list": "Nothing here yet",
      "cab.empty.list.text": "Tap the heart on a cocktail card or “Add to list…” in its window.",
      "cab.rm": "remove", "cab.rename": "Rename", "cab.delete": "Delete",
      "cab.del.list": "Delete the “{name}” category? The cocktails stay in your other lists.",
      "cab.del.coll": "Delete the “{name}” collection?", "cab.del.shared": "Delete the “{name}” collection? Its link will stop working.",
      "cab.newlist": "New category", "cab.newcoll": "New collection",
      "cab.newcoll.ph": "E.g. “Summer party”",
      "cab.colls.empty": "No collections yet", "cab.colls.empty.text": "Gather cocktails for an occasion and share them with friends, or open a collection file someone sent you.",
      "cab.back": "← All collections", "cab.coll.title": "Title", "cab.coll.desc": "Description",
      "cab.coll.desc.ph": "A few words about the collection — the recipient will see them",
      "cab.coll.q": "Search the collection and add cocktails", "cab.coll.q.ph": "Find in the collection or add…",
      "cab.coll.add": "Add to the collection", "cab.coll.found": "{n} of {all} found",
      "cab.coll.nohit": "This cocktail is not in the collection.", "cab.coll.nohit.add": "This cocktail is not in the collection, but you can add it.",
      "cab.coll.empty": "No cocktails yet — find them with the search above or via “Add to list…” in a cocktail window.",
      "cab.share": "Share a link", "cab.share.off": "Close the link", "cab.copy": "Copy", "cab.copied": "Copied",
      "cab.share.on": "The collection is open via link. Anyone with it can see the cocktails and save a copy.",
      "cab.share.guest": "Sign in to share links.", "cab.share.login": "Sign in",
      "cab.file": "Send as a file", "cab.file.get": "Download the file", "cab.share.send": "Send the link",
      "cab.file.text": "The file contains every recipe in the collection. It opens in any browser and can be saved in the app.",
      "cab.gate.off": "Offline mode is on and everything stays on this device. To sign in, switch to online mode in settings.",
      "cab.gate.set": "Open settings",
      "cab.out.lost": "Some changes are not on the server yet. If you sign out now, they will be lost. Sign out?",
      "cab.shared": "shared",
      "cab.notes": "Show my notes", "cab.notes.n": "notes in this collection: {n}",
      "cab.notes.on": "The recipient will see your notes on the cocktails in this collection. Only you can see your diary and ratings.",
      "cab.notes.off": "The recipient will not see your notes.",
      "cab.recent.text": "Recently opened cocktails: {n}. History is stored in this browser only.",
      "cab.recent.clear": "Clear history", "cab.recent.empty": "You haven't opened any cocktails yet",
      "cab.recent.empty.text": "Open any recipe in search — it will show up here.",
      "cab.acc.login": "Login", "cab.acc.created": "Account created",
      "cab.acc.sync": "Sync", "cab.acc.sync.ok": "all saved", "cab.acc.sync.wait": "saving…", "cab.acc.sync.bad": "not saved",
      "cab.held.rm": "Delete from this device", "cab.held.ask": "Delete all data of the {login} account from this device? Changes that are not on the server will be lost.",
      "err.too_large": "Your account data is over 512 KB, so the latest changes are saved on this device only. Shorten long notes or delete recipe versions you do not need.",
      "err.rejected": "The server did not accept the latest changes. They are saved on this device only.",
      "cab.acc.sessions": "Active sessions", "cab.acc.this": "this device", "cab.acc.end": "end",
      "cab.acc.seen": "active {d}", "cab.acc.endothers": "Sign out other devices", "cab.acc.logout": "Sign out",
      "cab.acc.offline": "The server is unavailable, so this is the data from this browser.",
      "cab.acc.netoff": "Offline mode is on. Your changes will be sent once you switch to online mode in settings.", "cab.acc.sync.off": "will be sent later",
      "cab.pw.change": "Change password", "cab.pw.title": "Change password",
      "cab.pw.old": "Current password", "cab.pw.new": "New password", "cab.pw.new2": "Repeat new password",
      "cab.pw.submit": "Save password", "cab.pw.cancel": "Cancel",
      "cab.pw.hint": "At least 8 characters. After the change you stay signed in on this device only.",
      "cab.pw.done": "Password changed. Other devices will need to sign in again.",
      "err.bad_old_password": "The current password is wrong.",
      "err.same_password": "The new password is the same as the current one.",
      "cab.in.title": "Sign in", "cab.reg.title": "Sign up",
      "cab.in.login": "Login", "cab.in.password": "Password", "cab.in.password2": "Repeat password",
      "cab.in.submit": "Sign in", "cab.reg.submit": "Create account",
      "cab.in.hint": "Latin letters, digits, dot, hyphen and underscore — 3 to 32 characters.",
      "cab.in.pwhint": "At least 8 characters. There is no password recovery yet — write it down.",
      "cab.in.merge": "Marks, collections, the diary, your bar and recipes from this browser will move to your account.",
      "cab.in.working": "Checking you are not a robot…",
      "err.bad_login": "Login: 3–32 characters — Latin letters, digits, “.”, “-”, “_”.",
      "err.bad_password": "Password must be 8 to 128 characters.",
      "err.mismatch": "Passwords do not match.",
      "err.login_taken": "This login is already taken.",
      "err.bad_credentials": "Wrong login or password.",
      "err.too_many_requests": "Too many requests. Wait a minute.", "err.wait": "Too many attempts. Try again in {n} {word}.",
      "err.too_many_attempts": "Too many failed attempts. Try again in 15 minutes.",
      "err.not_synced": "Your latest changes have not reached the server yet. Wait a few seconds and try again.", "err.offline": "No connection to the server.",
      "err.generic": "Something went wrong. Please try again.",
    },
  });
  const t = I.t;
  const TABS = ["marks", "colls", "recent", "account"];
  const n = k => `<span class="n">${k}</span>`;
  const word = k => plural(k, ["коктейль", "коктейля", "коктейлей"], ["cocktail", "cocktails"]);
  const known = ids => ids.filter(id => byId[id]);
  const fmtDate = (ts, time) => new Date(ts * 1000).toLocaleString(L, time
    ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "long", year: "numeric" });

  const h = readHash();
  let tab = TABS.includes(h.tab) ? h.tab : "marks";
  let listId = h.list || "fav";
  let collId = h.coll || "";
  let mode = "in";                // вход / регистрация
  let me = null, meErr = false, pwForm = false, pwDone = false;
  let query = "";

  /* ---------- шапка и вкладки ---------- */
  function head() {
    const bad = A.auth && A.syncError;
    const err = bad ? t("err." + bad) : A.held ? t("acc.held", { login: A.held }) : "";
    $("cabErr").textContent = err;               // ошибку показываем сразу, под «?» её не заметят
    $("cabErr").hidden = !err;
    $("cabSub").textContent = A.auth ? t("cab.sub.in", { login: A.auth.login }) : t("cab.sub.guest");
    document.querySelector(".help-btn").hidden = !!err;
    if (err) $("pageHelp").hidden = true;
    const marks = A.state.lists.reduce((s, l) => s + known(l.items).length, 0);
    const counts = { marks, colls: A.state.colls.length, recent: A.recent().length, account: "" };
    put($("cabTabs"), TABS.map(k => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}"
      class="${k === tab ? "on" : ""}">${esc(t("cab.tab." + k))}${counts[k] !== "" ? n(counts[k]) : ""}</button>`).join(""));
  }

  const grid = (ids, rm) => `<div class="grid">${ids.map(id => A.cardHTML(byId[id],
    A.noteHTML(id) + (rm ? `<span class="card-rm" role="button" tabindex="0" data-rm="${esc(id)}">${esc(t("cab.rm"))}</span>` : ""))).join("")}</div>`;
  const empty = (b, text) => `<div class="empty"><b>${esc(b)}</b>${esc(text)}</div>`;

  /* ---------- отметки ---------- */
  const MINE = "recipes";           // свои версии рецептов показываем рядом с отметками, хотя списком они не хранятся
  function marks() {
    const own = R.mine(), all = listId === MINE;
    if (!all && (!A.find(listId) || A.find(listId).title != null)) listId = "fav";
    const L = all ? { items: own.map(c => c.id) } : A.find(listId);
    const custom = !all && !A.BUILTIN.includes(L.id), name = all ? t("cab.recipes") : A.listName(L);
    const chips = A.state.lists.map(l => `<button class="tag g-occasion ${l.id === listId ? "on" : ""}" data-list="${esc(l.id)}">
      ${esc(A.listName(l))}<span class="n">${known(l.items).length}</span></button>`).join("")
      + `<button class="tag g-extra ${all ? "on" : ""}" data-list="${MINE}">${esc(t("cab.recipes"))}<span class="n">${own.length}</span></button>`;
    const ids = known(L.items);
    return `
      <div class="cab-chips">${chips}
        <form class="acc-new inline" data-new="list"><input maxlength="40" placeholder="${esc(t("cab.newlist"))}" aria-label="${esc(t("cab.newlist"))}"><button>+</button></form>
      </div>
      <div class="cab-list-head">
        <h2>${esc(name)}</h2><span class="count">${ids.length} ${word(ids.length)}</span>
        ${custom ? `<button class="clear-btn" data-rename="${esc(L.id)}">${esc(t("cab.rename"))}</button>
                    <button class="clear-btn danger" data-del="${esc(L.id)}">${esc(t("cab.delete"))}</button>` : ""}
      </div>
      ${ids.length ? grid(ids, !all) : all ? empty(t("cab.recipes.empty"), t("cab.recipes.text")) : empty(t("cab.empty.list"), t("cab.empty.list.text"))}`;
  }

  /* ---------- подборки ---------- */
  function collTile(c) {
    const ids = known(c.items);
    const glasses = ids.slice(0, 4).map(id => `<span class="mini">${window.BAR.glassSVG(byId[id], { mini: true })}</span>`).join("");
    return `<button class="coll-tile" data-open="${esc(c.id)}">
      <div class="coll-glasses">${glasses || `<span class="mini none"></span>`}</div>
      <b>${esc(A.listName(c))}</b>
      <span class="count">${ids.length} ${word(ids.length)}${A.shares[c.id] ? `, <span class="shared">${esc(t("cab.shared"))}</span>` : ""}</span>
      ${c.desc ? `<p>${esc(c.desc)}</p>` : ""}
    </button>`;
  }
  function colls() {
    const c = collId && A.find(collId);
    if (c && c.title != null) return coll(c);
    collId = "";
    return `
      <form class="coll-new" data-new="coll">
        <input maxlength="80" placeholder="${esc(t("cab.newcoll.ph"))}" aria-label="${esc(t("cab.newcoll"))}">
        <button class="btn">${esc(t("cab.newcoll"))}</button>
        <button type="button" class="btn ghost" data-openfile>${esc(t("cf.open"))}</button>
      </form>
      ${A.state.colls.length ? `<div class="coll-grid">${A.state.colls.map(collTile).join("")}</div>`
        : empty(t("cab.colls.empty"), t("cab.colls.empty.text"))}`;
  }
  function shareBlock(c) {
    const slug = A.shares[c.id];
    const cnt = known(c.items).filter(id => A.note(id)).length;
    const notes = `<label class="share-notes"><input type="checkbox" id="collNotes" ${c.notes ? "checked" : ""}>
        <span>${esc(t("cab.notes"))} <i>(${esc(t("cab.notes.n", { n: cnt }))})</i>
        <small>${esc(t(c.notes ? "cab.notes.on" : "cab.notes.off"))}</small></span></label>`;
    const file = `<div class="share-file"><button class="btn" data-sendfile ${known(c.items).length ? "" : "disabled"}>${esc(t(P.touch ? "cab.file" : "cab.file.get"))}</button>
      <small>${esc(t("cab.file.text"))}</small></div>`;
    if (!P.online) return `<div class="share-box">${file}${notes}</div>`;
    if (!A.auth) return `<div class="share-box">${file}${notes}
      <div class="share-link"><span>${esc(t("cab.share.guest"))}</span>
      <button class="btn ghost" data-goto="account">${esc(t("cab.share.login"))}</button></div></div>`;
    if (!slug) return `<div class="share-box">${file}${notes}
      <div class="share-link"><button class="btn ghost" data-share="${esc(c.id)}">${esc(t("cab.share"))}</button></div></div>`;
    const url = new URL("share.html?s=" + encodeURIComponent(slug), location.href).href;
    return `<div class="share-box on">
      <p>${esc(t("cab.share.on"))}</p>
      <div class="share-row"><input readonly value="${esc(url)}" aria-label="URL" id="shareUrl">
        ${P.touch && navigator.share ? `<button class="btn" data-sendlink>${esc(t("cab.share.send"))}</button>` : ""}
        <button class="btn ghost" data-copy>${esc(t("cab.copy"))}</button>
        <button class="clear-btn danger" data-unshare="${esc(c.id)}">${esc(t("cab.share.off"))}</button></div>
      ${file}${notes}
    </div>`;
  }
  /* одно поле и ищет внутри подборки, и предлагает добавить то, чего в ней нет */
  const hits = x => { const n = norm(x.name_ru + " " + x.name_en); return norm(query).split(/\s+/).every(w => n.includes(w)); };
  const candidates = c => query.trim() ? [...R.mine(), ...DATA.cocktails].filter(x => !c.items.includes(x.id) && hits(x)).slice(0, 8) : [];
  const collCount = (n, all) => query.trim() ? t("cab.coll.found", { n, all }) : `${all} ${word(all)}`;
  function collList(c) {
    const ids = known(c.items), found = ids.filter(id => hits(byId[id])), add = candidates(c);
    const sug = add.length ? `<div class="coll-sug"><span class="muted">${esc(t("cab.coll.add"))}:</span>${add.map(x =>
      `<button class="sug" data-add="${esc(x.id)}">${esc(title(x))}<span>+</span></button>`).join("")}</div>` : "";
    const none = !ids.length ? "cab.coll.empty" : add.length ? "cab.coll.nohit.add" : "cab.coll.nohit";
    return sug + (found.length ? grid(found, true) : `<div class="empty">${esc(t(none))}</div>`);
  }
  // открытую подборку обновляем по частям: поля, в которых печатают, и кнопки, на которые нажимают, остаются на месте
  function refreshColl() {
    const c = A.find(collId), ids = known(c.items);
    put($("collShare"), shareBlock(c));
    put($("collList"), collList(c));
    $("collName").textContent = A.listName(c);
    $("collCount").textContent = collCount(ids.filter(id => hits(byId[id])).length, ids.length);
    if ($("collQ").value !== query) $("collQ").value = query;
    for (const [id, v] of [["collTitle", c.title], ["collDesc", c.desc]]) {
      const el = $(id);
      if (document.activeElement !== el && !typed) el.value = v;
    }
  }
  /* название и описание сохраняем после паузы в наборе, а при уходе с поля или со страницы сразу */
  let typed = null, typedTimer = null;
  function flushTyped() {
    clearTimeout(typedTimer);
    const d = typed;
    typed = null;
    if (!d) return;
    const c = A.find(d.id), old = c && c[d.k];
    if (c && d.v !== old) A.mutate({ t: "edit", id: d.id, [d.k]: d.v });
  }
  function typeIn(el) {
    const k = el.id === "collTitle" ? "title" : "desc";
    if (typed && typed.k !== k) flushTyped();
    typed = { id: collId, k, v: k === "title" ? cut(el.value.trim(), 80) || t("acc.untitled") : cut(el.value, 500) };
    clearTimeout(typedTimer);
    typedTimer = setTimeout(flushTyped, 800);
  }
  window.addEventListener("pagehide", flushTyped);
  function coll(c) {
    const ids = known(c.items);
    return `
      <button class="clear-btn" data-back>${esc(t("cab.back"))}</button>
      <div class="coll-edit">
        <label><span>${esc(t("cab.coll.title"))}</span>
          <input id="collTitle" maxlength="80" value="${esc(c.title)}"></label>
        <label><span>${esc(t("cab.coll.desc"))}</span>
          <textarea id="collDesc" maxlength="500" rows="2" placeholder="${esc(t("cab.coll.desc.ph"))}">${esc(c.desc)}</textarea></label>
      </div>
      <div id="collShare"></div>
      <div class="cab-list-head">
        <h2 id="collName">${esc(A.listName(c))}</h2><span class="count" id="collCount" aria-live="polite">${esc(collCount(ids.filter(id => hits(byId[id])).length, ids.length))}</span>
        <button class="clear-btn danger" data-del="${esc(c.id)}">${esc(t("cab.delete"))}</button>
      </div>
      <div class="coll-add">
        <input id="collQ" type="search" autocomplete="off" placeholder="${esc(t("cab.coll.q.ph"))}" aria-label="${esc(t("cab.coll.q"))}" value="${esc(query)}">
      </div>
      <div id="collList"></div>`;
  }

  /* ---------- недавние ---------- */
  function recent() {
    const ids = A.recent();
    if (!ids.length) return empty(t("cab.recent.empty"), t("cab.recent.empty.text"));
    return `<div class="cab-list-head"><p class="muted">${esc(t("cab.recent.text", { n: ids.length }))}</p>
      <button class="clear-btn" data-clear-recent>${esc(t("cab.recent.clear"))}</button></div>${grid(ids, false)}`;
  }

  /* ---------- аккаунт ---------- */
  function device(ua) {
    const b = /YaBrowser/.test(ua) ? (L === "ru" ? "Яндекс Браузер" : "Yandex Browser") : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera"
      : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
    const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android"
      : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
    return [b, os].filter(Boolean).join(", ") || "—";
  }
  function account() {
    if (!A.auth) return (gate() || authForm()) + (A.held ? `<p><button class="clear-btn danger" data-forget>${esc(t("cab.held.rm"))}</button></p>` : "");
    const sessions = me ? me.sessions.map(s => `<li>
        <div><b>${esc(device(s.ua))}</b><span class="muted">${esc(t("cab.acc.seen", { d: fmtDate(s.last_seen, true) }))}</span></div>
        ${s.current ? `<span class="this">${esc(t("cab.acc.this"))}</span>`
          : `<button class="clear-btn" data-end="${esc(s.id)}">${esc(t("cab.acc.end"))}</button>`}</li>`).join("") : "";
    return `<div class="acc-panel">
      ${!P.online ? `<p class="muted">${esc(t("cab.acc.netoff"))}</p>` : meErr ? `<p class="form-err">${esc(t("cab.acc.offline"))}</p>` : ""}
      <dl class="acc-info">
        <div><dt>${esc(t("cab.acc.login"))}</dt><dd><b>${esc(A.auth.login)}</b></dd></div>
        <div><dt>${esc(t("cab.acc.created"))}</dt><dd>${esc(fmtDate(A.auth.created))}</dd></div>
        <div><dt>${esc(t("cab.acc.sync"))}</dt><dd>${esc(t(A.syncError ? "cab.acc.sync.bad" : A.pending ? (P.online ? "cab.acc.sync.wait" : "cab.acc.sync.off") : "cab.acc.sync.ok"))}</dd></div>
      </dl>
      ${pwDone ? `<p class="form-ok">${esc(t("cab.pw.done"))}</p>` : ""}
      ${pwForm ? `<h3>${esc(t("cab.pw.title"))}</h3>
        <form id="pwForm" class="auth-form pw-form" novalidate>
          <input name="username" autocomplete="username" value="${esc(A.auth.login)}" hidden>
          <label><span>${esc(t("cab.pw.old"))}</span>
            <input name="old" type="password" autocomplete="current-password" maxlength="128" required></label>
          <label><span>${esc(t("cab.pw.new"))}</span>
            <input name="new1" type="password" autocomplete="new-password" maxlength="128" required></label>
          <label><span>${esc(t("cab.pw.new2"))}</span>
            <input name="new2" type="password" autocomplete="new-password" maxlength="128" required></label>
          <small>${esc(t("cab.pw.hint"))}</small>
          <p class="form-err" id="authErr" hidden></p>
          <div class="acc-buttons">
            <button class="btn" type="submit">${esc(t("cab.pw.submit"))}</button>
            <button class="btn ghost" type="button" data-pwform="0">${esc(t("cab.pw.cancel"))}</button>
          </div>
        </form>` : ""}
      ${me ? `<h3>${esc(t("cab.acc.sessions"))}</h3><ul class="sessions">${sessions}</ul>` : ""}
      <div class="acc-buttons">
        ${pwForm ? "" : `<button class="btn ghost" data-pwform="1">${esc(t("cab.pw.change"))}</button>`}
        ${me && me.sessions.length > 1 ? `<button class="btn ghost" data-endothers>${esc(t("cab.acc.endothers"))}</button>` : ""}
        <button class="btn" data-logout>${esc(t("cab.acc.logout"))}</button>
      </div>
    </div>`;
  }
  /** Вместо формы входа, пока войти нельзя. */
  function gate() {
    if (!P.online) return `<div class="acc-panel"><p class="muted">${esc(t("cab.gate.off"))}</p>
      <a class="btn" href="settings.html">${esc(t("cab.gate.set"))}</a></div>`;
    return P.state === "up" && P.here ? "" : `<div class="acc-panel">${P.statusHTML()}</div>`;
  }
  function authForm() {
    const reg = mode === "reg";
    return `<div class="acc-panel narrow">
      <div class="mode-switch" role="group">
        <button data-mode="in" class="${reg ? "" : "on"}">${esc(t("cab.in.title"))}</button>
        <button data-mode="reg" class="${reg ? "on" : ""}">${esc(t("cab.reg.title"))}</button>
      </div>
      <form id="authForm" class="auth-form" novalidate>
        <label><span>${esc(t("cab.in.login"))}</span>
          <input name="login" value="${reg ? "" : esc(A.held || "")}" autocomplete="username" maxlength="32" required autocapitalize="none" spellcheck="false"></label>
        ${reg ? `<small>${esc(t("cab.in.hint"))}</small>` : ""}
        <label><span>${esc(t("cab.in.password"))}</span>
          <input name="password" type="password" autocomplete="${reg ? "new-password" : "current-password"}" maxlength="128" required></label>
        ${reg ? `<label><span>${esc(t("cab.in.password2"))}</span>
          <input name="password2" type="password" autocomplete="new-password" maxlength="128" required></label>
          <small>${esc(t("cab.in.pwhint"))}</small>` : ""}
        <p class="form-err" id="authErr" hidden></p>
        <button class="btn" type="submit">${esc(t(reg ? "cab.reg.submit" : "cab.in.submit"))}</button>
        <small class="muted">${esc(t("cab.in.merge"))}</small>
      </form>
    </div>`;
  }

  /* ---------- отрисовка ---------- */
  /** Меняет содержимое блока, только если оно стало другим. Начатый текст, фокус и курсор остаются. */
  function put(box, html) {
    const plain = html.replace(/\bgl\d+/g, "gl");       // номера рисунков бокалов каждый раз новые
    if (box.plain === plain) return;
    const a = document.activeElement, fid = a && a.id && box.contains(a) ? a.id : null;
    const sel = fid && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
    const back = A.keepDrafts(box);
    box.innerHTML = html;
    box.plain = plain;
    back();
    if (fid && $(fid)) { $(fid).focus({ preventScroll: true }); if (sel) $(fid).setSelectionRange(...sel); }
  }
  let shown = "";
  function render() {
    const c = tab === "colls" && collId ? A.find(collId) : null, view = c && c.title != null ? "coll:" + collId : tab;
    head();
    if (view !== shown) { flushTyped(); $("cabBody").plain = null; }
    if (view !== shown || view === tab) put($("cabBody"), { marks, colls, recent, account }[tab]());
    shown = view;
    if (view !== tab) refreshColl();
    writeHash({ tab: tab === "marks" ? "" : tab, list: tab === "marks" && listId !== "fav" ? listId : "",
                coll: tab === "colls" ? collId : "" });
  }
  // пока человек вводит логин и пароль, фоновые события не перерисовывают форму
  P.on(() => { if (tab === "account" ? !$("authForm") && !$("pwForm") : tab === "colls") render(); });
  A.on(() => {
    const typing = tab === "account" && (!A.auth && $("authForm") || A.auth && $("pwForm"));
    if (typing) head(); else render();
  });

  async function loadMe() {
    if (!A.auth) { if (P.online && P.state !== "check" && !(P.state === "up" && P.here)) P.ping(); return; }
    try { me = await A.api("me"); meErr = false; } catch (e) { if (e.status !== 401) meErr = true; }
    if (tab === "account") render();
  }

  /** Текст ошибки сервера. Если ждать дольше минуты, говорим сколько. */
  function errText(e) {
    const n = Math.ceil((e.wait || 0) / 60);
    if (e.message === "too_many_requests" && n > 1) return t("err.wait", { n, word: plural(n, ["минуту", "минуты", "минут"], ["minute", "minutes"]) });
    const code = "err." + (e.status === 0 ? "offline" : e.message);
    return t(code) !== code ? t(code) : t("err.generic");
  }
  function showErr(e) {
    const el = $("authErr"), text = !e ? "" : typeof e === "string" ? t("err." + e) : errText(e);
    if (!el) return;
    el.hidden = !text;
    el.textContent = text;
  }

  /* ---------- события ---------- */
  $("cabTabs").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    tab = b.dataset.tab; query = ""; pwForm = pwDone = false;
    if (tab === "account") loadMe();
    render();
  });

  const body = $("cabBody");
  body.addEventListener("click", async e => {
    const g = s => e.target.closest(s);
    let el;
    if ((el = g("[data-rm]"))) {
      e.preventDefault(); e.stopPropagation();
      A.toggle(tab === "colls" ? collId : listId, el.dataset.rm, false);
      return;
    }
    if ((el = g(".card"))) return openCocktail(el.dataset.id);
    if ((el = g("[data-list]"))) { listId = el.dataset.list; return render(); }
    if ((el = g("[data-open]"))) { collId = el.dataset.open; query = ""; render(); return scrollTo(0, 0); }
    if (g("[data-back]")) { collId = query = ""; return render(); }
    if ((el = g("[data-goto]"))) { tab = el.dataset.goto; loadMe(); return render(); }
    if (g("[data-openfile]")) return F.pick();
    if (g("[data-sendfile]")) return F.send(A.find(collId));
    if (g("[data-sendlink]")) return navigator.share({ title: A.listName(A.find(collId)), url: $("shareUrl").value }).catch(() => {});
    if ((el = g("[data-rename]"))) {
      const L = A.find(el.dataset.rename);
      const name = prompt(t("cab.rename"), L.name);
      if (name && name.trim()) A.mutate({ t: "edit", id: L.id, name: cut(name.trim(), 40) });
      return;
    }
    if ((el = g("[data-del]"))) {
      const L = A.find(el.dataset.del);
      if (confirm(t(L.title == null ? "cab.del.list" : A.shares[L.id] ? "cab.del.shared" : "cab.del.coll", { name: A.listName(L) }))) {
        A.mutate({ t: "del", id: L.id });
        if (L.title != null) collId = query = ""; else listId = "fav";
        render();
      }
      return;
    }
    if ((el = g("[data-add]"))) { A.toggle(collId, el.dataset.add, true); return; }
    if ((el = g("[data-share]"))) {
      el.disabled = true;
      try { await A.share(el.dataset.share); } catch (e) { alert(A.syncError ? t("err." + A.syncError) : e.status === 429 ? errText(e) : t(e.message === "not_synced" ? "err.not_synced" : "err.offline")); el.disabled = false; }
      return;
    }
    if ((el = g("[data-unshare]"))) { try { await A.unshare(el.dataset.unshare); } catch (_) { alert(t("err.offline")); } return; }
    if ((el = g("[data-copy]"))) {
      const inp = $("shareUrl");
      try { await navigator.clipboard.writeText(inp.value); } catch (_) { inp.select(); document.execCommand("copy"); }
      el.textContent = t("cab.copied");
      setTimeout(() => { el.textContent = t("cab.copy"); }, 1500);
      return;
    }
    if (g("[data-clear-recent]")) return A.clearRecent();
    if (g("[data-forget]")) { if (confirm(t("cab.held.ask", { login: A.held }))) A.forget(); return render(); }
    if ((el = g("[data-mode]"))) { mode = el.dataset.mode; return render(); }
    if ((el = g("[data-pwform]"))) {
      pwForm = el.dataset.pwform === "1"; pwDone = false;
      render();
      if (pwForm) $("pwForm").old.focus();
      return;
    }
    if ((el = g("[data-end]"))) {
      try { me = await A.api("sessions/" + el.dataset.end, { method: "DELETE" }); } catch (_) { /* ignore */ }
      return render();
    }
    if (g("[data-endothers]")) {
      try { me = await A.api("sessions/end-others", { method: "POST" }); } catch (_) { /* ignore */ }
      return render();
    }
    if (g("[data-logout]")) {
      await A.flush().catch(() => {});
      if (A.pending && !confirm(t("cab.out.lost"))) return;
      me = null; pwForm = pwDone = false; await A.logout(); tab = "account"; mode = "in"; loadMe(); return render();
    }
  });
  body.addEventListener("keydown", e => {
    const el = (e.key === "Enter" || e.key === " ") && e.target.closest("[data-rm]");
    if (el) { e.preventDefault(); e.stopPropagation(); A.toggle(tab === "colls" ? collId : listId, el.dataset.rm, false); }
  }, true);
  body.addEventListener("input", e => {
    if (e.target.id === "collQ") { query = e.target.value; refreshColl(); }
    if (e.target.id === "collTitle" || e.target.id === "collDesc") typeIn(e.target);
  });
  body.addEventListener("change", e => {
    if (e.target.id === "collTitle" || e.target.id === "collDesc") {
      flushTyped();
      setTimeout(() => { if (shown === "coll:" + collId) refreshColl(); }, 0);      // пустое название заменится на «Без названия»
    }
    if (e.target.id === "collNotes") { A.mutate({ t: "edit", id: collId, notes: e.target.checked }); A.sync(); }   // доступ меняем сразу
  });
  body.addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target;
    if (f.dataset.new) {
      const inp = f.querySelector("input"), name = inp.value.trim();
      if (!name) return;
      inp.value = "";
      if (f.dataset.new === "list") { const id = A.createList(name); if (id) { listId = id; render(); } }
      else { const id = A.createColl(name); if (id) { collId = id; query = ""; render(); } }
      return;
    }
    if (f.id === "pwForm") {
      const oldPw = f.old.value, newPw = f.new1.value;
      if (newPw.length < 8 || newPw.length > 128) return showErr("bad_password");
      if (newPw !== f.new2.value) return showErr("mismatch");
      if (newPw === oldPw) return showErr("same_password");
      const btn = f.querySelector("[type=submit]");
      btn.disabled = true; showErr("");
      try {
        me = await A.changePassword(oldPw, newPw);
        pwForm = false; pwDone = true;
        render();
      } catch (err) {
        btn.disabled = false;
        showErr(err);
      }
      return;
    }
    if (f.id !== "authForm") return;
    const login = f.login.value.trim(), password = f.password.value;
    const reg = mode === "reg";
    if (!/^[A-Za-z0-9_.\-]{3,32}$/.test(login)) return showErr(reg ? "bad_login" : "bad_credentials");
    if (password.length < (reg ? 8 : 1) || password.length > 128) return showErr(reg ? "bad_password" : "bad_credentials");
    if (reg && password !== f.password2.value) return showErr("mismatch");
    const btn = f.querySelector("[type=submit]"), label = btn.textContent;
    btn.disabled = true; btn.textContent = t("cab.in.working"); showErr("");
    try {
      await A.authenticate(reg ? "register" : "login", login, password);
      await loadMe();
      render();
    } catch (err) {
      btn.disabled = false; btn.textContent = label;
      showErr(err.message === "cancelled" ? "" : err);
    }
  });

  // переход по ссылке вида cabinet.html#tab=… с этой же страницы
  window.addEventListener("hashchange", () => {
    const h = readHash();
    const nt = TABS.includes(h.tab) ? h.tab : "marks";
    if (nt === tab && (h.coll || "") === collId && (h.list || "fav") === listId) return;
    tab = nt; collId = h.coll || ""; listId = h.list || "fav"; query = "";
    if (tab === "account") loadMe();
    render();
  });

  window.BAR.onModal = null;
  if (tab === "account") loadMe();
  A.pull(true);
  render();
})();
