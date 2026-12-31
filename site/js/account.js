/* Отметки, подборки, дневник (выпитое, оценки, заметки), свои версии рецептов, бар с покупками, недавние и аккаунт.
   Всё хранится в браузере (localStorage) и работает без входа. После входа изменения
   копятся в очереди операций и уходят на сервер одной пачкой через пару секунд:
   сервер хранит один JSON-документ с номером версии; при конфликте клиент берёт свежую
   версию и заново применяет к ней свои операции. «Недавние» на сервер не уходят.
   Подключается после common.js, shelf.js, drinks.js, recipes.js и до скрипта страницы. */
(function () {
  const I = window.I18N;
  const B = window.BAR;
  const R = window.RECIPES, DR = window.DRINKS, SH = window.SHELF;
  const NET = window.APP;                // режим связи: в офлайн-режиме на сервер ничего не отправляем
  const { DATA, byId, esc, title, subtitle, term, field, thumbHTML } = B;

  I.add({
    ru: {
      "acc.signin": "Войти", "title.cabinet": "Кабинет — Барная карта",
      "title.share": "Подборка — Барная карта",
      "acc.list.fav": "Избранное", "acc.list.want": "Хочу попробовать", "acc.list.tried": "Пробовал(а)",
      "acc.fav.add": "В избранное", "acc.fav.on": "В избранном", "acc.fav.remove": "Убрать из избранного",
      "acc.fav.add.aria": "В избранное: {name}", "acc.fav.remove.aria": "Убрать из избранного: {name}",
      "acc.merge.lost": "В аккаунте уже предельное число заметок (300), версий рецептов (100) или записей дневника (2000). Не перенеслось записей: {n}.",
      "acc.tolist": "В список…", "acc.menu.lists": "Отметки", "acc.menu.colls": "Подборки",
      "acc.menu.newcoll": "Новая подборка", "acc.menu.newlist": "Новая категория", "acc.menu.cabinet": "Открыть кабинет →",
      "acc.ended": "Сеанс закончился. Записи сохранены в аккаунте, войдите, чтобы снова их увидеть.",
      "acc.merge.limit": "Часть категорий или подборок с этого устройства не перенеслась: в аккаунте их уже предельное число (27 категорий, 50 подборок). Не перенеслись: {names}.",
      "acc.out.later": "Вы вышли на этом устройстве, но сервер сейчас недоступен. Мы завершим сеанс, когда связь появится, поэтому на чужом компьютере откройте сайт ещё раз с интернетом.",
      "acc.limit": "Достигнут предел: {what}.",
      "acc.limit.lists": "не больше 27 своих категорий", "acc.limit.colls": "не больше 50 подборок",
      "acc.limit.items": "не больше 500 коктейлей в одном списке",
      "acc.limit.log": "не больше 2000 записей в дневнике", "acc.limit.notes": "не больше 300 заметок",
      "acc.limit.recipes": "не больше 100 своих версий рецептов",
      "my.title": "Мои записи", "my.drink": "Выпил(а)", "my.drink.tip": "Записать в дневник с сегодняшней датой",
      "my.none": "В дневнике пока нет.", "my.times": "Выпито {n} {word}, последний раз {d}",
      "my.today": "сегодня", "my.yesterday": "вчера", "my.date": "Дата", "my.rm": "удалить", "my.rm.aria": "Удалить запись: {d}",
      "my.rate": "Моя оценка", "my.rate.n": "Оценка {n} из 5", "my.rate.clear": "Убрать оценку",
      "my.note": "Моя заметка", "my.note.ph": "Например: меньше сиропа, подавать очень холодным",
      "my.note.ph.drink": "Например: марка, где пробовали, стоит ли брать ещё",
      "my.note.hint.drink": "Сохраняется автоматически. Видна только вам.",
      "my.note.hint": "Сохраняется автоматически. Видна только вам, пока вы не откроете заметки в подборке.",
      "acc.untitled": "Без названия",
      "acc.held": "Сеанс закончился. На этом устройстве остались изменения, которых ещё нет в аккаунте. Войдите как {login}, и они сохранятся.",
      "acc.held.other": "На этом устройстве есть изменения аккаунта {login}, которых ещё нет на сервере. Если войти под другим логином, они пропадут. Продолжить?",
    },
    en: {
      "acc.signin": "Sign in", "title.cabinet": "Profile — Bar Map",
      "title.share": "Collection — Bar Map",
      "acc.list.fav": "Favorites", "acc.list.want": "Want to try", "acc.list.tried": "Tried",
      "acc.fav.add": "Add to favorites", "acc.fav.on": "In favorites", "acc.fav.remove": "Remove from favorites",
      "acc.fav.add.aria": "Add to favorites: {name}", "acc.fav.remove.aria": "Remove from favorites: {name}",
      "acc.merge.lost": "The account already has the maximum number of notes (300), recipe versions (100) or diary entries (2000). Entries not moved: {n}.",
      "acc.tolist": "Add to list…", "acc.menu.lists": "Marks", "acc.menu.colls": "Collections",
      "acc.menu.newcoll": "New collection", "acc.menu.newlist": "New category", "acc.menu.cabinet": "Open profile →",
      "acc.ended": "Your session has ended. Your records are saved in the account, sign in to see them again.",
      "acc.merge.limit": "Some categories or collections from this device were not moved: the account already has the maximum (27 categories, 50 collections). Not moved: {names}.",
      "acc.out.later": "You are signed out on this device, but the server cannot be reached. We will end the session once the connection is back, so on a shared computer open the site again while online.",
      "acc.limit": "Limit reached: {what}.",
      "acc.limit.lists": "at most 27 custom categories", "acc.limit.colls": "at most 50 collections",
      "acc.limit.items": "at most 500 cocktails per list",
      "acc.limit.log": "at most 2000 diary entries", "acc.limit.notes": "at most 300 notes",
      "acc.limit.recipes": "at most 100 recipe versions of your own",
      "my.title": "My notes", "my.drink": "Had it", "my.drink.tip": "Add to the diary with today's date",
      "my.none": "Not in your diary yet.", "my.times": "Had it {n} {word}, last time {d}",
      "my.today": "today", "my.yesterday": "yesterday", "my.date": "Date", "my.rm": "delete", "my.rm.aria": "Delete entry: {d}",
      "my.rate": "My rating", "my.rate.n": "Rate {n} out of 5", "my.rate.clear": "Clear rating",
      "my.note": "My note", "my.note.ph": "E.g. less syrup, serve very cold",
      "my.note.ph.drink": "E.g. the brand, where you had it, whether to get it again",
      "my.note.hint.drink": "Saved automatically. Only you can see it.",
      "my.note.hint": "Saved automatically. Only you can see it until you show notes in a collection.",
      "acc.untitled": "Untitled",
      "acc.held": "Your session has ended. This device still has changes that are not in your account yet. Sign in as {login} to save them.",
      "acc.held.other": "This device has changes from the {login} account that are not on the server yet. If you sign in with another login, they will be lost. Continue?",
    },
  });
  const t = I.t;

  /* ---------- локальное хранилище ---------- */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* приватный режим */ } },
    del(k) { try { localStorage.removeItem(k); } catch (_) { /* ignore */ } },
  };
  const K = { state: "bar.state", pending: "bar.pending", ver: "bar.ver", auth: "bar.auth",
              recent: "bar.recent", pulled: "bar.pulled", shares: "bar.shares", held: "bar.held", bye: "bar.bye" };
  const BUILTIN = ["fav", "want", "tried"];
  const LIMITS = { lists: 27, colls: 50, items: 500, log: 2000, notes: 300, recipes: 100 };
  const NOTE_LEN = 500;
  const cut = B.cut;
  const RECENT_MAX = 30;

  const blank = () => ({ lists: BUILTIN.map(id => ({ id, items: [] })), colls: [], log: [], rates: {}, notes: {}, recipes: [], bar: [], buy: [] });
  function normalize(s) {
    s = s && typeof s === "object" ? s : {};
    const lists = (Array.isArray(s.lists) ? s.lists : []).filter(Boolean);
    const colls = Array.isArray(s.colls) ? s.colls : [];
    const dict = o => (o && typeof o === "object" && !Array.isArray(o) ? { ...o } : {});
    const fix = l => ({ ...l, items: Array.isArray(l.items) ? l.items.filter(x => typeof x === "string") : [] });
    return {
      lists: [...BUILTIN.map(id => fix(lists.find(l => l.id === id) || { id })),
              ...lists.filter(l => !BUILTIN.includes(l.id)).map(fix)],
      colls: colls.filter(Boolean).map(fix),
      log: (Array.isArray(s.log) ? s.log : []).filter(e => e && e.id && e.c && e.d).map(e => ({ ...e })),   // {id, c: коктейль, d: "2026-12-22"}
      rates: dict(s.rates), notes: dict(s.notes),                                    // по id коктейля
      recipes: (Array.isArray(s.recipes) ? s.recipes : []).filter(r => r && r.id && r.c && Array.isArray(r.ing)),       // см. recipes.js
      ...SH.clean(s),                                                                // bar и buy, см. shelf.js
    };
  }
  const newId = p => p + "_" + (Math.random().toString(36).slice(2) + "00000000").slice(0, 8);

  LS.del("bar.pw");                       // раньше здесь лежал пароль, стираем его и у тех, кто входил на прежней версии
  let state = normalize(LS.get(K.state));
  let auth = LS.get(K.auth, null);
  let pending = LS.get(K.pending, []);
  let ver = LS.get(K.ver, 0);
  let shares = LS.get(K.shares, {});
  let syncErr = "";                       // почему сервер не принял данные, пока только too_large или rejected
  /** Логин, чей сеанс закончился раньше, чем изменения попали на сервер. Очередь ждёт входа под ним. */
  const held = () => LS.get(K.held, null);

  function save() {
    LS.set(K.state, state); LS.set(K.pending, pending); LS.set(K.ver, ver); LS.set(K.shares, shares);
    SH.store(state);
  }

  /* ---------- операции: одна и та же функция меняет и локальную, и серверную копию ---------- */
  const find = (s, id) => s.lists.find(l => l.id === id) || s.colls.find(c => c.id === id);
  function apply(s, op) {
    const L = find(s, op.id);
    switch (op.t) {
      case "add": if (L && !L.items.includes(op.c) && L.items.length < LIMITS.items) L.items.unshift(op.c); break;
      case "rm": if (L) L.items = L.items.filter(x => x !== op.c); break;
      case "newList": if (!L && s.lists.length - BUILTIN.length < LIMITS.lists) s.lists.push({ id: op.id, name: op.name, items: [] }); break;
      case "newColl": if (!L && s.colls.length < LIMITS.colls) s.colls.unshift({ id: op.id, title: op.title, desc: op.desc || "",
                                                 items: [...(op.items || [])], created: op.created || 0, notes: !!op.notes }); break;
      case "edit":
        if (!L) break;
        if (op.name != null && L.name != null) L.name = op.name;
        if (op.title != null && L.title != null) L.title = op.title;
        if (op.desc != null && L.title != null) L.desc = op.desc;
        if (op.notes != null && L.title != null) L.notes = !!op.notes;
        break;
      case "del":
        if (BUILTIN.includes(op.id)) break;
        s.lists = s.lists.filter(x => x.id !== op.id);
        s.colls = s.colls.filter(x => x.id !== op.id);
        break;
      case "drink": {                                  // выпитый коктейль сам попадает в «Пробовал(а)», а пиво и вино нет
        if (s.log.some(e => e.id === op.id) || s.log.length >= LIMITS.log) break;
        s.log.unshift({ id: op.id, c: op.c, d: op.d });
        if (DR.is(op.c)) break;
        const T = find(s, "tried"), own = s.recipes.find(r => r.id === op.c), c = own ? own.c : op.c;   // у версии отмечаем исходный коктейль
        if (!T.items.includes(c) && T.items.length < LIMITS.items) T.items.unshift(c);
        break;
      }
      case "recipe": {
        const k = s.recipes.findIndex(r => r.id === op.r.id);
        if (k >= 0) s.recipes[k] = op.r; else if (s.recipes.length < LIMITS.recipes) s.recipes.unshift(op.r);
        break;
      }
      case "unrecipe": {                               // записи дневника не теряем, они переходят к исходному коктейлю
        const r = s.recipes.find(x => x.id === op.id);
        if (!r) break;
        s.recipes = s.recipes.filter(x => x !== r);
        [...s.lists, ...s.colls].forEach(l => { l.items = l.items.filter(x => x !== op.id); });
        s.log.forEach(e => { if (e.c === op.id) e.c = r.c; });
        delete s.rates[op.id]; delete s.notes[op.id];
        break;
      }
      case "undrink": s.log = s.log.filter(e => e.id !== op.id); break;
      case "redate": s.log.forEach(e => { if (e.id === op.id) e.d = op.d; }); break;
      case "rate": if (op.v) s.rates[op.c] = op.v; else delete s.rates[op.c]; break;
      case "note":                                     // лишнюю заметку не берём: из-за неё сервер отверг бы весь документ
        if (!op.v) delete s.notes[op.c];
        else if (s.notes[op.c] || Object.keys(s.notes).length < LIMITS.notes) s.notes[op.c] = op.v;
        break;
      case "bar": case "buy": SH.apply(s, op); break;
    }
  }

  /** Держим в byId объекты своих версий, чтобы остальной код открывал их как коктейли. */
  let shown = [];
  function syncRecipes() {
    shown.forEach(id => { delete byId[id]; });
    shown = [];
    for (const r of state.recipes) {
      let c = null;
      try { c = R.build(r); } catch (e) { console.error(e); }      // одна испорченная запись не должна ронять страницу
      if (c) { byId[r.id] = c; shown.push(r.id); }
    }
  }
  syncRecipes();

  const listeners = new Set();
  const emit = () => { syncRecipes(); listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); };

  function mutate(...ops) {
    for (const op of ops) {
      apply(state, op);
      if (auth || held()) pending.push(op);
    }
    if (auth) scheduleSync();
    save();
    emit();
  }

  // другая вкладка что-то поменяла — подхватываем
  function reread() {
    const raw = LS.get(K.state);                      // вкладка с прежней версией сайта записывает состояние без бара и покупок, свои не теряем
    state = normalize(raw && (!raw.bar || !raw.buy) ? { ...raw, bar: raw.bar || state.bar, buy: raw.buy || state.buy } : raw);
    auth = LS.get(K.auth, null);
    pending = LS.get(K.pending, []); ver = LS.get(K.ver, 0); shares = LS.get(K.shares, {});
    emit();
  }
  // страница вернулась из кэша переходов: за это время могли выйти из аккаунта или что-то записать
  window.addEventListener("pageshow", e => {
    if (!e.persisted) return;
    reread();
    if (auth && pending.length) scheduleSync(300);
  });
  /** Бар и покупки могли изменить без нас: статический сайт на этом же адресе или версия, которая о них в состоянии не знала. */
  function adoptShelf() {
    const ops = SH.diff(state, SH.stored(state));
    if (ops.length) mutate(...ops);
  }
  let shelfTimer = null;
  window.addEventListener("storage", e => {
    if (e.key === K.state || e.key === K.auth) reread();
    // соседняя вкладка пишет очередь и версию после состояния, их подхватываем отдельно, иначе вкладки затирали бы их друг другу
    if (e.key === K.pending) pending = LS.get(K.pending, []);
    if (e.key === K.ver) ver = LS.get(K.ver, 0);
    if (e.key !== SH.KEYS.bar && e.key !== SH.KEYS.buy) return;
    clearTimeout(shelfTimer);                          // другая вкладка пишет состояние и эти ключи по очереди, ждём все записи
    shelfTimer = setTimeout(() => { reread(); adoptShelf(); }, 300);
  });

  /* ---------- сервер ---------- */
  async function api(path, opts = {}) {
    if (!NET.online && !opts.always) { const e = new Error("offline"); e.status = 0; throw e; }
    const method = opts.method || "GET";
    const headers = {};
    if (opts.body) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-Bar"] = "1";
    let r;
    try {
      r = await fetch("/api/" + path, { method, headers, credentials: "same-origin", keepalive: !!opts.keepalive,
                                         body: opts.body ? JSON.stringify(opts.body) : undefined });
    } catch (_) {
      const e = new Error("offline"); e.status = 0; throw e;
    }
    let j = {};
    try { j = await r.json(); } catch (_) { /* пусто */ }
    if (!r.ok) {
      if (r.status === 401 && auth && !opts.noLogout) endSession();
      const e = new Error(j.error || "http_" + r.status); e.status = r.status; e.data = j; e.wait = +r.headers.get("Retry-After") || 0; throw e;
    }
    return j;
  }

  let timer = null, syncing = null;
  function scheduleSync(delay = 2500) {
    clearTimeout(timer);
    timer = setTimeout(() => sync(), delay);
  }
  function rebase(srv) {
    const s = normalize(srv.data);
    pending.forEach(op => apply(s, op));
    state = s; ver = srv.version; shares = srv.shares || shares;
  }
  /** Отправить накопленные изменения. Возвращает промис — им пользуется «Поделиться». */
  function sync() {
    if (!auth || !pending.length || !NET.online) return Promise.resolve();   // очередь дождётся онлайн-режима
    if (syncing) return syncing;
    clearTimeout(timer);
    syncing = (async () => {
      let retry = 0;
      try {
        for (let tries = 0; tries < 3; tries++) {
          const sent = pending.map(op => JSON.stringify(op));
          try {
            const r = await api("state", { method: "PUT", body: { base: ver, data: state } });
            ver = r.version; shares = r.shares || shares;
            // убираем именно отправленное: пока ждали ответа, очередь могла смениться правками соседней вкладки
            pending = pending.filter(op => { const i = sent.indexOf(JSON.stringify(op)); if (i >= 0) sent.splice(i, 1); return i < 0; });
            syncErr = "";
            break;
          } catch (e) {
            if (e.status !== 409) throw e;
            rebase(e.data);
          }
        }
      } catch (e) {
        // сервер не принял сам документ: изменения оставляем и пробуем снова после следующей правки, а не по таймеру
        if (e.status === 400 || e.status === 413) syncErr = e.status === 413 ? "too_large" : "rejected";
        else if (e.status !== 401) retry = e.status === 429 ? 30000 : 15000;
      } finally {
        syncing = null;
        save(); emit();
        if (pending.length && auth && (retry || !syncErr)) scheduleSync(retry || 2500);
      }
    })();
    return syncing;
  }
  /** Дождаться, пока отправится всё, включая правки, сделанные во время отправки. */
  async function flush() {
    for (let i = 0; i < 4 && auth && pending.length && NET.online && !(i && syncErr); i++) await sync();
  }
  // уходим со страницы — отправляем хвост без ожидания ответа
  let leaving = false;
  window.addEventListener("pagehide", () => {
    leaving = true;
    flushNote();
    if (auth && pending.length && !syncing)
      api("state", { method: "PUT", keepalive: true, body: { base: ver, data: state } })
        .then(r => { ver = r.version; pending = []; save(); }).catch(() => {});
  });
  window.addEventListener("pageshow", () => { leaving = false; });
  // приложение свернули: на телефоне его могут закрыть без pagehide, а обычный запрос, в отличие от keepalive, не ограничен 64 КБ
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden" || leaving) return;
    flushNote();
    sync();
  });

  /** Забрать свежую версию с сервера (не чаще раза в 30 секунд, если не force). */
  async function pull(force) {
    if (!auth || !NET.online) return;
    if (!force && Date.now() - LS.get(K.pulled, 0) < 30000) return;
    LS.set(K.pulled, Date.now());
    const had = ver;
    try {
      const srv = await api("state");
      if (srv.version < ver && ver !== had) return;   // пока ждали ответ, успели отправить правку, и он уже устарел
      rebase(srv);
      save(); emit();
      if (pending.length) sync();
    } catch (_) { /* офлайн — работаем с локальной копией */ }
  }

  /* ---------- proof-of-work: SHA-256 на чистом JS (WebCrypto слишком медленный на миллион вызовов) ---------- */
  const KK = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  const W = new Uint32Array(64);
  /** SHA-256 ASCII-строки; возвращает первые два 32-битных слова — больше для проверки не нужно. */
  function sha256head(str) {
    const len = str.length, nb = (len + 9 + 63) >> 6;
    const M = new Uint32Array(nb * 16);
    for (let i = 0; i < len; i++) M[i >> 2] |= str.charCodeAt(i) << (24 - (i & 3) * 8);
    M[len >> 2] |= 0x80 << (24 - (len & 3) * 8);
    M[nb * 16 - 1] = len * 8;
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a,
        h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    for (let b = 0; b < nb; b++) {
      for (let i = 0; i < 16; i++) W[i] = M[b * 16 + i];
      for (let i = 16; i < 64; i++) {
        const x = W[i - 15], y = W[i - 2];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        W[i] = W[i - 16] + s0 + W[i - 7] + s1;
      }
      let a = h0, bb = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const t1 = (h + S1 + ((e & f) ^ (~e & g)) + KK[i] + W[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const t2 = (S0 + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + bb) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    return [h0 >>> 0, h1 >>> 0];
  }
  const zeroBits = (h, bits) => bits <= 32 ? (h[0] >>> (32 - bits)) === 0
    : h[0] === 0 && (h[1] >>> (64 - bits)) === 0;
  async function solvePow(c, bits) {
    for (let n = 0; n < 2 ** 31; n++) {
      if (zeroBits(sha256head(c + ":" + n), bits)) return String(n);
      if (n % 25000 === 24999) await new Promise(r => setTimeout(r, 0));   // не замораживаем страницу
    }
    throw new Error("pow_failed");
  }

  /* ---------- вход, регистрация, выход ---------- */
  function guestOps(g, s) {
    const ops = [];
    for (const r of [...g.recipes].reverse()) if (!s.recipes.some(x => x.id === r.id)) ops.push({ t: "recipe", r });
    for (const l of g.lists) {
      let id = l.id;
      if (!BUILTIN.includes(id)) {
        const same = s.lists.find(x => x.name && String(x.name).toLowerCase() === String(l.name).toLowerCase());
        if (same) id = same.id;
        else ops.push({ t: "newList", id, name: l.name });
      }
      for (const c of [...l.items].reverse()) ops.push({ t: "add", id, c });
    }
    for (const c of [...g.colls].reverse())
      if (!find(s, c.id)) ops.push({ t: "newColl", id: c.id, title: c.title, desc: c.desc, items: c.items, created: c.created, notes: c.notes });
    for (const e of [...g.log].reverse()) ops.push({ t: "drink", id: e.id, c: e.c, d: e.d });
    for (const [c, v] of Object.entries(g.rates)) if (!s.rates[c]) ops.push({ t: "rate", c, v });
    for (const [c, v] of Object.entries(g.notes)) {      // разные заметки к одному коктейлю склеиваем
      const old = s.notes[c];
      if (!old || !old.includes(v)) ops.push({ t: "note", c, v: cut(old ? old + "\n" + v : v, NOTE_LEN) });
    }
    if (g.bar.length) ops.push({ t: "bar", ns: g.bar, v: 1 });
    for (const x of g.buy) if (!s.bar.includes(x.n)) ops.push({ t: "buy", ns: [x.n], v: 1, c: x.c });
    return ops;
  }
  /** Перенесённые заметки, версии и записи дневника, которым в пределах аккаунта не хватило места. */
  const unfit = ops => ops.filter(op => op.t === "note" ? op.v && !state.notes[op.c]
    : op.t === "recipe" ? !state.recipes.some(r => r.id === op.r.id) : op.t === "drink" && !state.log.some(e => e.id === op.id));
  async function authenticate(kind, login, password) {
    const was = held(), mine = was && kind === "login" && was.toLowerCase() === login.toLowerCase();
    if (was && !mine && !confirm(t("acc.held.other", { login: was }))) throw new Error("cancelled");
    const p = await api("pow");
    const n = await solvePow(p.c, p.bits);
    const r = await api(kind, { method: "POST", noLogout: true, body: { login, password, pow: { c: p.c, n } } });
    // входом считаем только ответ с данными: если связь оборвётся между запросами, записи гостя останутся на месте
    const srv = await api("state");
    auth = { login: r.login, created: r.created };
    LS.set(K.auth, auth);
    // данные, собранные без входа, переносим в аккаунт, а прерванный сеанс продолжаем с его очередью
    if (!mine) pending = guestOps(was ? blank() : state, normalize(srv.data));
    LS.del(K.held); LS.del(K.bye);
    rebase(srv);
    // что не поместилось в пределы аккаунта, на сервер не отправляем, но говорим об этом
    const lost = mine ? [] : pending.filter(op => (op.t === "newList" || op.t === "newColl") && !find(state, op.id));
    pending = pending.filter(op => !lost.some(x => x.id === op.id));
    const extra = mine ? [] : unfit(pending);          // сравниваем сами операции: у заметок своего id нет
    pending = pending.filter(op => !extra.includes(op));
    LS.set(K.pulled, Date.now());
    save(); emit();
    if (lost.length) alert(t("acc.merge.limit", { names: lost.map(op => op.name || op.title || t("acc.untitled")).join(", ") }));
    if (extra.length) alert(t("acc.merge.lost", { n: extra.length }));
    await flush();
    return auth;
  }
  function dropAuth() {
    auth = null; state = blank(); pending = []; ver = 0; shares = {}; syncErr = "";
    clearTimeout(timer);
    // за этим же устройством может войти другой человек, поэтому убираем и недавние, и черновик рецепта, и открытый файл подборки
    [K.auth, K.pulled, K.held, K.recent, "bar.draft", "bar.myBarScope"].forEach(LS.del);
    try { sessionStorage.removeItem("bar.import"); } catch (_) { /* ignore */ }
    save(); emit();
  }
  /** Сеанс закончился сам (срок, смена пароля, выход с другого устройства). Если всё уже на сервере, данные
      с устройства убираем, а если нет, оставляем их вместе с очередью до следующего входа. */
  function endSession() {
    if (held() || !LS.get(K.auth, null)) return reread();    // другая вкладка уже всё сделала
    if (!pending.length) { dropAuth(); return toast(t("acc.ended")); }
    LS.set(K.held, auth.login);
    auth = null; shares = {}; syncErr = "";
    clearTimeout(timer);
    [K.auth, K.pulled].forEach(LS.del);
    save(); emit();
    if (!document.getElementById("cabBody")) toast(t("acc.held", { login: held() }));    // в кабинете об этом сказано под заголовком
  }
  function toast(text) {
    const el = document.createElement("div");
    el.className = "app-toast"; el.setAttribute("role", "status");
    el.innerHTML = `<span>${esc(text)}</span><a class="btn" href="cabinet.html#tab=account">${esc(t("acc.signin"))}</a>
      <button type="button" class="clear-btn">${esc(t("app.update.later"))}</button>`;
    el.querySelector("button").onclick = () => el.remove();
    document.body.appendChild(el);
  }
  async function logout() {
    await flush().catch(() => {});
    let ok = true;                                    // сеанс завершаем и в офлайн-режиме: выйти человек попросил сам
    try { await api("logout", { method: "POST", always: true, noLogout: true }); } catch (e) { ok = e.status > 0; }
    if (!ok) LS.set(K.bye, 1);
    dropAuth();
    if (!ok) alert(t("acc.out.later"));
  }
  /** Выход, который не дошёл до сервера, повторяем, когда появляется связь. */
  async function sayBye() {
    if (auth || !LS.get(K.bye, 0)) return;
    try { await api("logout", { method: "POST", always: true, noLogout: true }); LS.del(K.bye); } catch (e) { if (e.status > 0) LS.del(K.bye); }
  }
  window.addEventListener("online", sayBye);

  /* ---------- недавние ---------- */
  const recent = () => { const r = LS.get(K.recent, []); return Array.isArray(r) ? r.filter(id => byId[id]) : []; };
  function pushRecent(id) {
    if (byId[id].drink || byId[id].foreign) return;
    const r = [id, ...recent().filter(x => x !== id)].slice(0, RECENT_MAX);
    LS.set(K.recent, r);
  }

  /* ---------- резервная копия ---------- */
  /** Добавить данные из копии к тому, что уже есть. Файл мог быть испорчен, поэтому берём только то, что похоже на правду. */
  function restore(raw, recentIds) {
    const g = normalize(raw);
    const str = (v, n) => (typeof v === "string" ? cut(v, n) : "");
    g.recipes = g.recipes.map(R.clean).filter(r => r && R.build(r));
    const own = new Set(g.recipes.map(r => r.id)), known = c => byId[c] || own.has(c);
    const ids = L => [...new Set(L.items.filter(known))].slice(0, LIMITS.items);
    const okId = (x, p) => typeof x === "string" && new RegExp(`^${p}_[a-z0-9]{4,16}$`).test(x);     // те же правила, что в server/app.py
    g.lists = g.lists.filter(l => BUILTIN.includes(l.id) || okId(l.id, "l")).map(l => ({ id: l.id, name: str(l.name, 40), items: ids(l) }));
    g.colls = g.colls.filter(c => okId(c.id, "c")).map(c => ({ id: c.id, title: str(c.title, 80) || t("acc.untitled"), desc: str(c.desc, 500),
      items: ids(c), created: Number(c.created) || 0, notes: c.notes === true }));
    g.log = g.log.filter(e => okId(e.id, "d") && known(e.c) && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(e.d));
    g.rates = Object.fromEntries(Object.entries(g.rates).filter(([c, v]) => known(c) && [1, 2, 3, 4, 5].includes(v)));
    g.notes = Object.fromEntries(Object.entries(g.notes).filter(([c, v]) => known(c) && str(v, 1)));
    g.bar = g.bar.filter(n => DATA.ingredients[n]);
    g.buy = g.buy.filter(x => DATA.ingredients[x.n]).map(x => ({ n: x.n, c: x.c.filter(c => byId[c]) }));
    let lists = state.lists.length - BUILTIN.length, colls = state.colls.length;
    const ops = guestOps(g, state);
    for (const op of ops) {
      if (op.t === "newList" && !find(state, op.id) && ++lists > LIMITS.lists) continue;
      if (op.t === "newColl" && ++colls > LIMITS.colls) continue;
      apply(state, op);
      if (auth || held()) pending.push(op);
    }
    LS.set(K.recent, [...new Set([...recent(), ...recentIds])].filter(id => byId[id]).slice(0, RECENT_MAX));
    const extra = unfit(ops);
    pending = pending.filter(op => !extra.includes(op));
    save(); emit();
    if (auth) scheduleSync();
    if (extra.length) alert(t("acc.merge.lost", { n: extra.length }));
  }

  /* ---------- удобные функции ---------- */
  const has = (lid, cid) => { const L = find(state, lid); return !!L && L.items.includes(cid); };
  const listName = l => l.title != null ? (l.title || t("acc.untitled"))
    : BUILTIN.includes(l.id) ? t("acc.list." + l.id) : (l.name || t("acc.untitled"));
  function limitAlert(what) { alert(t("acc.limit", { what: t("acc.limit." + what) })); }
  function toggle(lid, cid, on) {
    const L = find(state, lid);
    if (!L) return;
    on = on ?? !L.items.includes(cid);
    if (on && L.items.length >= LIMITS.items) return limitAlert("items");
    mutate({ t: on ? "add" : "rm", id: lid, c: cid });
  }
  function createList(name) {
    if (state.lists.length - BUILTIN.length >= LIMITS.lists) return limitAlert("lists"), null;
    const id = newId("l");
    mutate({ t: "newList", id, name: cut(String(name).trim(), 40) || t("acc.untitled") });
    return id;
  }
  function createColl(title, items = [], desc = "") {
    if (state.colls.length >= LIMITS.colls) return limitAlert("colls"), null;
    const id = newId("c");
    mutate({ t: "newColl", id, title: cut(String(title).trim(), 80) || t("acc.untitled"),
             desc: cut(desc, 500), items: items.slice(0, LIMITS.items), created: Date.now() });
    return id;
  }

  /* ---------- дневник: выпитое, оценка, заметка ---------- */
  const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = () => isoDay(new Date());
  const parseDay = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  function dayName(s) {
    const now = new Date(), y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (s === isoDay(now)) return t("my.today");
    if (s === isoDay(y)) return t("my.yesterday");
    const d = parseDay(s);
    return d.toLocaleDateString(B.L, { day: "numeric", month: "long", ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
  }
  /** Записи дневника, свежие первыми. Если задан cid, то только по этому коктейлю. */
  const drinks = cid => state.log.filter(e => byId[e.c] && (!cid || e.c === cid)).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  const timesWord = n => B.plural(n, ["раз", "раза", "раз"], ["time", "times"]);
  const rate = cid => state.rates[cid] || 0;
  const note = cid => state.notes[cid] || "";
  function drink(cid, d = today()) {
    if (state.log.length >= LIMITS.log) return limitAlert("log");
    const id = newId("d"), tried = find(state, "tried").items.length;
    mutate({ t: "drink", id, c: cid, d });
    const now = find(state, "tried").items;
    if (now.length > tried) marked[id] = now[0];
    return id;
  }
  const marked = {};                                   // записи этой страницы, которые сами поставили «Пробовал(а)»
  /** Отменить только что сделанную запись целиком, вместе с отметкой, если её поставила она. */
  function undoDrink(id) {
    const c = marked[id];
    mutate({ t: "undrink", id });
    if (c && !state.log.some(e => e.c === c)) mutate({ t: "rm", id: "tried", c });
  }

  /* ---------- свои версии рецептов ---------- */
  /** Сохранить версию (новую без id). Возвращает её id или null, если достигнут предел. */
  function saveRecipe(r) {
    const isNew = !state.recipes.some(x => x.id === r.id);
    if (isNew && state.recipes.length >= LIMITS.recipes) return limitAlert("recipes"), null;
    const doc = R.clean({ ...r, id: isNew ? newId("r") : r.id });
    if (!doc) return null;
    mutate({ t: "recipe", r: doc });
    return doc.id;
  }
  /** Взять себе версию из чужой подборки. Если такая уже есть, второй раз не заводим. */
  function copyRecipe(r) {
    const body = x => JSON.stringify([x.c, x.name, x.s, x.ing, x.how, x.note]);
    const same = state.recipes.find(x => body(x) === body(r));
    return same ? same.id : saveRecipe({ ...r, id: null, created: Date.now() });
  }
  function setNote(cid, text) {
    const v = cut(String(text).trim(), NOTE_LEN);
    if (v === note(cid)) return;
    if (v && !note(cid) && Object.keys(state.notes).length >= LIMITS.notes) return limitAlert("notes");
    mutate({ t: "note", c: cid, v });
  }
  // заметку сохраняем после паузы в наборе, а при уходе со страницы сразу
  let noteTimer = null, noteDraft = null;
  function flushNote() {
    clearTimeout(noteTimer);
    const d = noteDraft;
    noteDraft = null;
    if (d) setNote(d.c, d.v);
  }
  function draftNote(c, v) {
    noteDraft = { c, v };
    clearTimeout(noteTimer);
    noteTimer = setTimeout(flushNote, 800);
  }

  const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.4 2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8L6.7 20l1-6-4.4-4.2 6-.9z"/></svg>`;
  /** Кнопки оценки. Обновляем их на месте, чтобы не терять фокус. */
  function starsHTML(cid) {
    return `<span class="stars" role="group" aria-label="${esc(t("my.rate"))}" data-stars="${esc(cid)}">${[1, 2, 3, 4, 5].map(k =>
      `<button type="button" data-rate="${k}">${STAR}</button>`).join("")}</span>`;
  }
  /** Оценка для карточек (только чтение). */
  const starsText = cid => rate(cid) ? `<span class="stars ro" role="img" aria-label="${esc(t("my.rate.n", { n: rate(cid) }))}">${[1, 2, 3, 4, 5].map(k =>
    `<i class="${k <= rate(cid) ? "on" : ""}">${STAR}</i>`).join("")}</span>` : "";
  function refreshStars() {
    document.querySelectorAll("[data-stars]").forEach(el => {
      const v = rate(el.dataset.stars);
      el.querySelectorAll("[data-rate]").forEach(b => {
        const k = +b.dataset.rate, label = t(k === v ? "my.rate.clear" : "my.rate.n", { n: k });
        b.classList.toggle("on", k <= v);
        b.setAttribute("aria-pressed", k === v);
        b.setAttribute("aria-label", label); b.title = label;
      });
    });
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-rate]");
    if (!b) return;
    const c = b.parentElement.dataset.stars, k = +b.dataset.rate;
    mutate({ t: "rate", c, v: k === rate(c) ? 0 : k });
  });
  /** Начало заметки для карточки. */
  const noteHTML = cid => note(cid) ? `<p class="card-note">${esc(note(cid))}</p>` : "";

  /* блок «Мои записи» в окне коктейля */
  function mineHTML(id) {
    const kind = byId[id].drink ? ".drink" : "";
    return `<section class="mine" data-mine>
      <h3>${esc(t("my.title"))}</h3>
      <div class="mine-grid">
        <div>
          <p class="mine-sum" aria-live="polite"></p>
          <ul class="mine-log"></ul>
          <div class="mine-rate"><span>${esc(t("my.rate"))}</span>${starsHTML(id)}</div>
        </div>
        <label class="mine-note"><span>${esc(t("my.note"))}</span>
          <textarea maxlength="${NOTE_LEN}" rows="4" placeholder="${esc(t("my.note.ph" + kind))}">${esc(note(id))}</textarea>
          <small>${esc(t("my.note.hint" + kind))}</small></label>
      </div>
    </section>`;
  }
  function refreshMine() {
    const box = document.querySelector("[data-mine]");
    if (!box || !openId) return;
    const list = drinks(openId), n = list.length;
    box.querySelector(".mine-sum").textContent = n ? t("my.times", { n, word: timesWord(n), d: dayName(list[0].d) }) : t("my.none");
    const ul = box.querySelector(".mine-log");
    // пока человек набирает дату, список не трогаем, перерисуем его после ухода с поля
    if (!(ul.contains(document.activeElement) && document.activeElement.type === "date"))
      ul.innerHTML = list.map(e => `<li><input type="date" value="${esc(e.d)}" min="2000-01-01" max="${today()}" data-redate="${esc(e.id)}" aria-label="${esc(t("my.date"))}">
        <button type="button" class="clear-btn danger" data-undrink="${esc(e.id)}" aria-label="${esc(t("my.rm.aria", { d: dayName(e.d) }))}">${esc(t("my.rm"))}</button></li>`).join("");
    const ta = box.querySelector("textarea");
    if (document.activeElement !== ta && !noteDraft) ta.value = note(openId);
    const cnt = document.querySelector(".modal .drink-n");
    if (cnt) { cnt.textContent = n; cnt.hidden = !n; }
    refreshStars();
  }
  function bindMine(box, id) {
    box.addEventListener("input", e => { if (e.target.tagName === "TEXTAREA") draftNote(id, e.target.value); });
    box.addEventListener("change", e => {
      const el = e.target;
      if (el.tagName === "TEXTAREA") return flushNote();
      if (el.dataset.redate && el.value && el.validity.valid) mutate({ t: "redate", id: el.dataset.redate, d: el.value });
    });
    box.addEventListener("focusout", e => { if (e.target.type === "date") setTimeout(refreshMine, 0); });
    box.addEventListener("click", e => {
      const b = e.target.closest("[data-undrink]");
      if (b) mutate({ t: "undrink", id: b.dataset.undrink });
    });
  }

  /* ---------- сердечко на карточке ---------- */
  const HEART = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.6-4.6-9.4-9.5C1.4 7.6 3.6 4.3 7 4.3c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.3 4.4 6.5-1.8 4.9-9.4 9.5-9.4 9.5z"/></svg>`;
  const favAria = (id, on) => t(on ? "acc.fav.remove.aria" : "acc.fav.add.aria", { name: byId[id] ? B.title(byId[id]) : "" });
  function favBtn(id) {
    const on = has("fav", id);
    const label = t(on ? "acc.fav.remove" : "acc.fav.add");
    return `<span class="fav-btn${on ? " on" : ""}" role="button" tabindex="0" data-fav="${esc(id)}"
      aria-pressed="${on}" aria-label="${esc(favAria(id, on))}" title="${esc(label)}">${HEART}</span>`;
  }
  function refreshHearts() {
    document.querySelectorAll("[data-fav]").forEach(el => {
      const on = has("fav", el.dataset.fav);
      el.classList.toggle("on", on);
      el.setAttribute("aria-pressed", on);
      const label = t(on ? "acc.fav.remove" : "acc.fav.add");
      el.setAttribute("aria-label", favAria(el.dataset.fav, on)); el.title = label;
      const txt = el.querySelector(".fav-txt");
      if (txt) txt.textContent = t(on ? "acc.fav.on" : "acc.fav.add");
    });
  }
  // перехват в фазе capture: сердечко живёт внутри кнопки-карточки и не должно открывать коктейль
  document.addEventListener("click", e => {
    const el = e.target.closest && e.target.closest("[data-fav]");
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    toggle("fav", el.dataset.fav);
  }, true);
  document.addEventListener("keydown", e => {
    const el = (e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest("[data-fav]");
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    toggle("fav", el.dataset.fav);
  }, true);

  /** Карточка коктейля — как в поиске, с сердечком. extra — HTML внизу карточки. */
  function cardHTML(c, extra = "") {
    const short = (field(c, "description") || field(c, "instructions") || "").split(/(?<=[.!?])\s/)[0];
    const chip = (cls, text) => `<span class="tag sm static ${cls}">${esc(text)}</span>`;
    const flavors = c.drink ? chip("g-base", c.kind) : c.version ? chip("g-extra", c.tag)
      : c.flavor.slice(0, 3).map(f => chip("g-flavor", term(f))).join("");
    const sub = c.version ? c.version.name : [subtitle(c), c.drink ? c.abv : term(c.base_spirit)].filter(Boolean).join(", ");
    return `<button class="card" data-id="${esc(c.id)}">
      ${thumbHTML(c, { badge: true, fav: true })}
      <div class="card-body">
        <h3 class="card-title">${esc(c.version ? c.baseTitle : title(c))}</h3>
        <div class="card-sub">${esc(sub)}</div>
        <p class="card-desc${c.version ? " diff" : ""}">${esc(c.version ? c.diff : short)}</p>
        <div class="card-tags">${flavors}</div>
        ${extra}
      </div>
    </button>`;
  }

  /* ---------- кнопки в окне коктейля ---------- */
  let openId = null;
  function actionsHTML(id) {
    const c = byId[id];
    if (c.foreign) return `<div class="acc-actions">${R.buttonsHTML(c)}</div>`;      // версия из чужой подборки: сначала её нужно сохранить
    return `<div class="acc-actions">
      ${c.drink ? "" : `<button type="button" class="acc-btn fav-big" data-fav="${esc(id)}">${HEART}<span class="fav-txt"></span></button>`}
      <button type="button" class="acc-btn" data-drink title="${esc(t("my.drink.tip"))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5h15L12 13.5zM12 13.5V20M8 20h8"/></svg>${esc(t("my.drink"))}<b class="drink-n" hidden></b></button>
      ${c.drink ? "" : `<div class="acc-menu-wrap">
        <button type="button" class="acc-btn" data-acc-menu aria-haspopup="true" aria-expanded="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>${esc(t("acc.tolist"))}</button>
        <div class="acc-menu" hidden></div>
      </div>${R.buttonsHTML(c)}`}
    </div>`;
  }
  function menuHTML(id) {
    const row = l => `<label class="acc-check"><input type="checkbox" data-in="${esc(l.id)}" ${l.items.includes(id) ? "checked" : ""}>
      <span>${esc(listName(l))}</span><i>${l.items.length}</i></label>`;
    return `
      <div class="acc-menu-sec">${esc(t("acc.menu.lists"))}</div>
      ${state.lists.map(row).join("")}
      <form class="acc-new" data-new="list"><input maxlength="40" placeholder="${esc(t("acc.menu.newlist"))}" aria-label="${esc(t("acc.menu.newlist"))}"><button>+</button></form>
      <div class="acc-menu-sec">${esc(t("acc.menu.colls"))}</div>
      ${state.colls.map(row).join("")}
      <form class="acc-new" data-new="coll"><input maxlength="80" placeholder="${esc(t("acc.menu.newcoll"))}" aria-label="${esc(t("acc.menu.newcoll"))}"><button>+</button></form>
      <a class="acc-menu-foot" href="cabinet.html">${esc(t("acc.menu.cabinet"))}</a>`;
  }
  function renderMenu(menu) {
    const back = keepDrafts(menu), focus = B.keepFocus(menu);
    menu.innerHTML = menuHTML(openId);
    back(); focus();
  }
  /** Запоминает начатое в формах «новая категория» и «новая подборка» и возвращает функцию, которая восстановит это после перерисовки. */
  function keepDrafts(box) {
    const kept = [...box.querySelectorAll("form[data-new]")].map(f => {
      const i = f.querySelector("input"), on = document.activeElement === i;
      return { k: f.dataset.new, v: i.value, sel: on && [i.selectionStart, i.selectionEnd] };
    });
    return () => kept.forEach(({ k, v, sel }) => {
      const i = box.querySelector(`form[data-new="${k}"] input`);
      if (!i) return;
      i.value = v;
      if (sel) { i.focus(); i.setSelectionRange(...sel); }
    });
  }
  document.addEventListener("bar:cocktail", e => {
    const { id, modal } = e.detail;
    flushNote();                                       // сохраняем недописанную заметку предыдущего коктейля
    openId = id;
    pushRecent(id);
    const head = modal.querySelector(".modal-head");
    if (!head) return;
    head.insertAdjacentHTML("beforeend", actionsHTML(id));
    refreshHearts();
    if (byId[id].foreign) return;
    head.querySelector("[data-drink]").addEventListener("click", () => drink(id));
    modal.querySelector(".modal-row").insertAdjacentHTML("afterend", mineHTML(id));
    bindMine(modal.querySelector("[data-mine]"), id);
    refreshMine();
    const wrap = head.querySelector(".acc-menu-wrap");
    if (!wrap) return;                                 // напиток в списки не кладём
    const btn = wrap.querySelector("[data-acc-menu]"), menu = wrap.querySelector(".acc-menu");
    const show = on => {
      menu.hidden = !on; btn.setAttribute("aria-expanded", on);
      if (!on) return;
      renderMenu(menu);
      // на узком экране кнопка справа — сдвигаем меню влево, чтобы оно не вылезало за край
      menu.style.left = "0px";
      const over = menu.getBoundingClientRect().right - (document.documentElement.clientWidth - 10);
      if (over > 0) menu.style.left = -over + "px";
    };
    btn.addEventListener("click", () => show(menu.hidden));
    modal.addEventListener("click", ev => { if (!menu.hidden && !wrap.contains(ev.target)) show(false); });
    menu.addEventListener("change", ev => {
      const cb = ev.target.closest("[data-in]");
      if (cb) toggle(cb.dataset.in, id, cb.checked);
    });
    menu.addEventListener("submit", ev => {
      ev.preventDefault();
      const f = ev.target, inp = f.querySelector("input"), name = inp.value.trim();
      if (!name) return;
      inp.value = "";
      const lid = f.dataset.new === "list" ? createList(name) : createColl(name);
      if (lid) toggle(lid, id, true);
      renderMenu(menu);
    });
    menu.addEventListener("keydown", ev => { if (ev.key === "Escape") { ev.stopPropagation(); show(false); btn.focus(); } });
  });
  listeners.add(SH.changed);
  listeners.add(() => {
    refreshHearts();
    refreshMine();
    const menu = document.querySelector(".modal-back.open .acc-menu:not([hidden])");
    if (menu && openId) renderMenu(menu);
    mountHeader();
  });

  /* ---------- ссылка на кабинет в шапке ---------- */
  function mountHeader() {
    const bar = document.querySelector(".topbar");
    if (!bar) return;
    let a = bar.querySelector(".acc-link");
    if (!a) {
      a = document.createElement("a");
      a.className = "acc-link";
      a.href = "cabinet.html";
      bar.appendChild(a);
    }
    if (/cabinet\.html$/.test(location.pathname)) a.classList.add("active");
    const label = auth ? auth.login : t("acc.signin");
    a.title = t("nav.cabinet");
    a.setAttribute("aria-label", `${t("nav.cabinet")}: ${label}`);
    a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4"/></svg><span>${esc(label)}</span>`;
    a.classList.toggle("in", !!auth);
  }
  mountHeader();

  window.ACC = {
    get state() { return state; }, get auth() { return auth; }, get shares() { return shares; },
    get pending() { return pending.length; }, get syncError() { return syncErr; }, get held() { return held(); }, forget: dropAuth, keepDrafts,
    BUILTIN, LIMITS, has, toggle, mutate, createList, createColl, listName, recent, find: id => find(state, id),
    saveRecipe, copyRecipe, drinks, drink, undoDrink, rate, note, starsHTML, starsText, noteHTML, refreshStars, timesWord, today, isoDay, parseDay, dayName,
    clearRecent: () => { LS.set(K.recent, []); emit(); },
    /** Сменить пароль; сервер завершает остальные сессии и возвращает свежий /api/me. */
    async changePassword(oldPw, newPw) {
      const me = await api("password", { method: "POST", body: { old: oldPw, new: newPw } });
      emit();
      return me;
    },
    on: fn => listeners.add(fn), api, sync, flush, pull, logout, authenticate, cardHTML, favBtn, restore,
    async share(collId) {
      await flush();
      if (pending.length) throw new Error(syncErr || (NET.online ? "not_synced" : "offline"));
      const r = await api("share", { method: "POST", body: { coll: collId } });
      shares = r.shares; save(); emit();
      return r.slug;
    },
    async unshare(collId) {
      const r = await api("share/" + encodeURIComponent(shares[collId]), { method: "DELETE" });
      shares = r.shares; save(); emit();
    },
  };
  B.favBtn = favBtn;

  adoptShelf();
  let wasOnline = NET.online;
  NET.on(() => { if (NET.online !== wasOnline) { wasOnline = NET.online; if (wasOnline) pull(true); } });
  sayBye();
  pull();
  // очередь, которую не успела отправить предыдущая страница. Если сервер эти правки уже получил, повтор ничего не изменит
  if (auth && pending.length) scheduleSync(300);
})();
