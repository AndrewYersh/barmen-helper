/* Что стоит в баре и что нужно купить, а также состав рецепта с отметками наличия и порциями.
   Бар: массив базовых имён. Покупки: [{ n: ингредиент, c: [id коктейлей, для которых он нужен] }].
   В полной версии оба списка лежат в состоянии пользователя (account.js) и синхронизируются с аккаунтом,
   без account.js (статический сайт) хранятся в localStorage. Ключи в localStorage ведём в обоих случаях:
   статический сайт и приложение могут жить на одном адресе, и тогда бар у них общий.
   Подключается после common.js и до account.js, к window.ACC обращается уже по событиям. */
(function () {
  const I = window.I18N, B = window.BAR;
  const { DATA, byId, esc, field, title, rawName, ingName, ingCategory, fmtAmount } = B;

  I.add({
    ru: {
      "sh.have": "есть в баре", "sh.lack": "нет в баре",
      "sh.swap": "замена:", "sh.swap.have": "замена из бара:",
      "sh.sum": "Есть {a} из {b}", "sh.sum.all": "Всё есть в баре",
      "sh.sum.alc": "Алкоголь: есть {a} из {b}", "sh.sum.alc.all": "Весь алкоголь есть в баре",
      "sh.buy": "В покупки", "sh.buy.on": "В покупках", "sh.buy.all": "Всё недостающее в покупки",
      "sh.buy.aria": "Добавить в покупки: {name}", "sh.buy.on.aria": "Убрать из покупок: {name}",
      "sh.portions": "Порции", "sh.less": "Меньше порций", "sh.more": "Больше порций",
    },
    en: {
      "sh.have": "in your bar", "sh.lack": "not in your bar",
      "sh.swap": "substitute:", "sh.swap.have": "substitute from your bar:",
      "sh.sum": "You have {a} of {b}", "sh.sum.all": "Everything is in your bar",
      "sh.sum.alc": "Alcohol: you have {a} of {b}", "sh.sum.alc.all": "All the alcohol is in your bar",
      "sh.buy": "To shopping list", "sh.buy.on": "On the list", "sh.buy.all": "Add everything missing to the list",
      "sh.buy.aria": "Add to the shopping list: {name}", "sh.buy.on.aria": "Remove from the shopping list: {name}",
      "sh.portions": "Servings", "sh.less": "Fewer servings", "sh.more": "More servings",
    },
  });
  const t = I.t;

  const KEYS = { bar: "bar.myBar", buy: "bar.buy" };
  const LIMITS = { bar: 300, buy: 200, c: 20, name: 60 };
  const MAX_PORTIONS = 20;
  const ALC_CATS = new Set(["Крепкий алкоголь", "Ликёры", "Вермуты и аперитивы", "Вино, игристое, пиво"]);
  const NOT_ALC = new Set(["Безалкогольный аперитив"]);
  const BASICS = new Set(["Вода", "Лёд", "Сахар", "Сахарный сироп", "Соль"]);
  // что ещё «есть», если отмечено это: из фрукта можно выжать сок, из яйца взять белок, игристое = шампанское
  const IMPLIES = {
    "Лайм": ["Сок лайма"], "Лимон": ["Сок лимона"], "Апельсин": ["Апельсиновый сок"],
    "Ананас": ["Ананасовый сок"], "Яблоко": ["Яблочный сок"], "Яйцо": ["Яичный белок"],
    "Игристое вино": ["Шампанское"], "Шампанское": ["Игристое вино"],
  };
  const isAlc = n => ALC_CATS.has(ingCategory(n)) && !NOT_ALC.has(n);

  /* ---------- данные ---------- */
  const okName = n => typeof n === "string" && n.length > 0 && n.length <= LIMITS.name;
  /** Приводит бар и покупки к правильной форме: данные приходят и с сервера, и из файла копии. */
  function clean(s) {
    const arr = v => (Array.isArray(v) ? v : []);
    const buy = new Map();
    for (const x of arr(s && s.buy))
      if (x && okName(x.n) && !buy.has(x.n) && buy.size < LIMITS.buy)
        buy.set(x.n, { n: x.n, c: [...new Set(arr(x.c).filter(c => typeof c === "string"))].slice(0, LIMITS.c) });
    return { bar: [...new Set(arr(s && s.bar).filter(okName))].slice(0, LIMITS.bar), buy: [...buy.values()] };
  }
  /** Операции { t: "bar" | "buy", ns: имена, v: 1 добавить или 0 убрать, c: id коктейлей (только для покупок) }.
      Если покупку убирают для коктейлей из c, строка остаётся, пока нужна хотя бы одному другому. */
  function apply(s, op) {
    for (const n of op.ns) {
      if (op.t === "bar") {
        if (!op.v) { s.bar = s.bar.filter(x => x !== n); continue; }
        if (!s.bar.includes(n) && s.bar.length < LIMITS.bar) s.bar.push(n);
        s.buy = s.buy.filter(x => x.n !== n);                   // появилось в баре, значит покупать уже не нужно
      } else if (!op.v) {
        const c = op.c || [], x = c.length && s.buy.find(b => b.n === n);
        if (x) x.c = x.c.filter(id => !c.includes(id));
        if (!x || !x.c.length) s.buy = s.buy.filter(b => b.n !== n);
      } else {
        let x = s.buy.find(b => b.n === n);
        if (!x) { if (s.buy.length >= LIMITS.buy) continue; s.buy.push(x = { n, c: [] }); }
        x.c = [...new Set([...x.c, ...(op.c || [])])].slice(0, LIMITS.c);
      }
    }
  }
  /** Чем список to отличается от from: операции, которые превращают один в другой. */
  function diff(from, to) {
    const ops = [], add = to.bar.filter(n => !from.bar.includes(n)), rm = from.bar.filter(n => !to.bar.includes(n));
    if (add.length) ops.push({ t: "bar", ns: add, v: 1 });
    if (rm.length) ops.push({ t: "bar", ns: rm, v: 0 });
    const gone = from.buy.filter(x => !to.buy.some(y => y.n === x.n) && !add.includes(x.n)).map(x => x.n);
    if (gone.length) ops.push({ t: "buy", ns: gone, v: 0 });
    for (const y of to.buy) {
      const x = from.buy.find(z => z.n === y.n), less = x ? x.c.filter(c => !y.c.includes(c)) : [];
      if (less.length) ops.push({ t: "buy", ns: [y.n], v: 0, c: less });
      if (!x || y.c.some(c => !x.c.includes(c)) || less.length && !y.c.length) ops.push({ t: "buy", ns: [y.n], v: 1, c: y.c });
    }
    return ops;
  }

  const read = k => { try { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch (_) { return null; } };
  /** То, что лежит в localStorage. Если списка там нет или он испорчен, берём его из base. */
  const stored = base => {
    const bar = read(KEYS.bar), buy = read(KEYS.buy);
    return clean({ bar: Array.isArray(bar) ? bar : base.bar, buy: Array.isArray(buy) ? buy : base.buy });
  };
  function store(s) {
    try {
      localStorage.setItem(KEYS.bar, JSON.stringify(s.bar));
      localStorage.setItem(KEYS.buy, JSON.stringify(s.buy));
    } catch (_) { /* приватный режим */ }
  }

  const acc = () => (window.ACC && window.ACC.state && window.ACC.state.bar ? window.ACC : null);
  let local = null, cache = null;
  const state = () => { const A = acc(); return A ? A.state : (local = local || stored({ bar: [], buy: [] })); };
  /** Отмеченное в баре и всё, что из этого следует. Имена, которых нет в данных, не показываем, но и не теряем. */
  function view() {
    if (cache) return cache;
    const s = state(), sel = new Set(s.bar.filter(n => DATA.ingredients[n] && !BASICS.has(n))), avail = new Set([...sel, ...BASICS]);
    for (const n of sel) for (const m of IMPLIES[n] || []) avail.add(m);
    return (cache = { sel, avail, buy: s.buy.filter(x => DATA.ingredients[x.n]) });
  }
  const listeners = new Set();
  function changed() {
    cache = null;
    refresh();
    listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  }
  function change(...ops) {
    const A = acc();
    if (A) return A.mutate(...ops);                             // account.js сам сохранит и вызовет changed()
    const s = state();
    ops.forEach(op => apply(s, op));
    store(s);
    changed();
  }
  window.addEventListener("storage", e => {
    if (!acc() && (e.key === KEYS.bar || e.key === KEYS.buy)) { local = null; changed(); }
  });

  const has = n => view().avail.has(n);
  /** Есть ли в покупках, а если задан cid, то есть ли именно для этого коктейля. */
  const inBuy = (n, cid) => view().buy.some(x => x.n === n && (!cid || x.c.includes(cid)));
  const mode = () => (localStorageMode() === "alc" ? "alc" : "all");
  function localStorageMode() { try { return localStorage.getItem("bar.myBarMode"); } catch (_) { return null; } }

  /* ---------- кнопка «В покупки» ---------- */
  const names = ns => ns.map(ingName).join(", ");
  const buyLabel = (on, all) => `<span aria-hidden="true">${on ? "✓" : "+"}</span> ${esc(t(on ? "sh.buy.on" : all ? "sh.buy.all" : "sh.buy"))}`;
  function buyBtn(ns, { cid = "", all = false } = {}) {
    const on = ns.every(n => inBuy(n, cid));
    return `<button type="button" class="buy-btn" data-tobuy="${esc(JSON.stringify(ns))}" data-for="${esc(cid)}" ${all ? "data-all" : ""}
      aria-pressed="${on}" aria-label="${esc(t(on ? "sh.buy.on.aria" : "sh.buy.aria", { name: names(ns) }))}">${buyLabel(on, all)}</button>`;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-tobuy]");
    if (!b) return;
    const ns = JSON.parse(b.dataset.tobuy), c = b.dataset.for, on = ns.every(n => inBuy(n, c));
    change({ t: "buy", ns, v: on ? 0 : 1, c: c ? [c] : [] });
  });

  /* ---------- состав рецепта ---------- */
  let cur = null, portions = 1;

  /** Есть ли строка рецепта в баре: null, если сказать нельзя (бар пуст или ингредиента нет в данных). */
  function status(i) {
    if (!view().sel.size) return null;
    let ns = i.canon.filter(n => DATA.ingredients[n]);
    if (mode() === "alc") ns = ns.filter(isAlc);                // в этом режиме отмечают только бутылки
    if (!ns.length) return null;
    if ((i.alt || []).some(has)) return { miss: [] };           // «джин или водка»: подойдёт любой
    return { miss: ns.filter(n => !has(n)) };
  }
  /** Лучшая замена: сначала то, что стоит в баре и подходит, затем самая близкая. */
  function swapHTML(n) {
    const list = ((DATA.substitutions || {})[n] || []).slice().sort((a, b) => a.level - b.level);
    if (!list.length) return "";
    const own = list.find(s => s.level < 3 && view().sel.has(s.name)), s = own || list[0];
    const name = field(s, "name") !== s.name ? field(s, "name") : ingName(s.name);
    return `<span class="sh-swap">${esc(t(own ? "sh.swap.have" : "sh.swap"))}
      ${DATA.ingredients[s.name] ? `<button type="button" class="ing-link" data-ing-info="${esc(s.name)}">${esc(name)}</button>` : esc(name)}${
      s.level === 3 ? `, ${esc(t("subs.level.3"))}` : ""}</span>`;
  }
  const ICON = {
    have: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>`,
    lack: `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5"/></svg>`,
  };
  function rowHTML(i, st, cid) {
    const name = esc(rawName(i).replace(/\s*\((опц\.|optional)\)/i, "")), k = i.canon[0];
    const mark = i.was ? t("rc.was", { n: fmtAmount(i.was, portions) || "—" }) : i.mark;   // отличие своей версии (recipes.js)
    const key = st && (st.miss.length ? "lack" : "have");
    return `<li class="${key || ""}">
      ${key ? `<span class="sh-ic" role="img" aria-label="${esc(t("sh." + key))}" title="${esc(t("sh." + key))}">${ICON[key]}</span>` : ""}
      ${DATA.ingredients[k] ? `<button type="button" class="ing-link" data-ing-info="${esc(k)}"
        title="${esc(t("info.aria", { name: ingName(k) }))}">${name}</button>` : `<span class="ing-own">${name}</span>`}
      ${i.optional ? `<span class="opt">${esc(t("modal.optional"))}</span>` : ""}${mark ? `<span class="mark">${esc(mark)}</span>` : ""}
      <span class="amt">${esc(fmtAmount(i, portions))}</span>
      ${key === "lack" ? `<div class="sh-lack">${st.miss.length === 1 ? swapHTML(st.miss[0]) : ""}${buyBtn(st.miss, { cid })}</div>` : ""}</li>`;
  }
  function bodyHTML(c) {
    const cid = c.version ? c.version.c : c.id;                 // покупаем для коктейля, а не для отдельной версии
    const rows = c.ingredients.map(i => [i, status(i)]);
    const need = rows.filter(([i, st]) => st && !i.optional), ok = need.filter(([, st]) => !st.miss.length).length;
    // про ингредиент, которого нет в данных (бывает в своих версиях), ничего не знаем, поэтому «всё есть» не обещаем
    const unknown = mode() === "alc" ? 0 : rows.filter(([i, st]) => !st && !i.optional).length;
    const miss = [...new Set(need.flatMap(([, st]) => st.miss))], key = "sh.sum" + (mode() === "alc" ? ".alc" : "");
    return `<ul class="recipe${rows.some(([, st]) => st) ? " marked" : ""}">${rows.map(([i, st]) => rowHTML(i, st, cid)).join("")}</ul>
      ${need.length ? `<div class="sh-sum"><span>${esc(miss.length || unknown ? t(key, { a: ok, b: need.length + unknown }) : t(key + ".all"))}</span>
        ${miss.length > 1 ? buyBtn(miss, { cid, all: true }) : ""}</div>` : ""}`;
  }
  const portionText = () => `${portions} ${I.plural(portions, ["порция", "порции", "порций"], ["serving", "servings"])}`;
  /** Заголовок «Состав» со счётчиком порций и сам состав. */
  function recipe(c) {
    cur = c;
    return `<div class="sh-head"><h3>${esc(t("modal.recipe"))}</h3>
        <div class="portions" role="group" aria-label="${esc(t("sh.portions"))}">
          <button type="button" data-portion="-1" aria-label="${esc(t("sh.less"))}" ${portions <= 1 ? "disabled" : ""}>−</button>
          <span aria-live="polite">${esc(portionText())}</span>
          <button type="button" data-portion="1" aria-label="${esc(t("sh.more"))}" ${portions >= MAX_PORTIONS ? "disabled" : ""}>+</button>
        </div></div>
      <div class="sh-body">${bodyHTML(c)}</div>`;
  }
  /** Обновить открытый рецепт и кнопки «В покупки» на месте, не теряя фокус. */
  function refresh() {
    const body = document.querySelector(".modal-back.open .sh-body");
    if (body && cur) {
      const i = [...body.querySelectorAll("button")].indexOf(document.activeElement);
      body.innerHTML = bodyHTML(cur);
      if (i >= 0) { const b = body.querySelectorAll("button")[i]; if (b) b.focus({ preventScroll: true }); }
    }
    document.querySelectorAll(".buy-btn").forEach(b => {
      const ns = JSON.parse(b.dataset.tobuy), on = ns.every(n => inBuy(n, b.dataset.for));
      b.setAttribute("aria-pressed", on);
      b.setAttribute("aria-label", t(on ? "sh.buy.on.aria" : "sh.buy.aria", { name: names(ns) }));
      b.innerHTML = buyLabel(on, b.hasAttribute("data-all"));
    });
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-portion]");
    if (!b) return;
    portions = Math.min(MAX_PORTIONS, Math.max(1, portions + +b.dataset.portion));
    const box = b.parentElement;
    box.querySelector("span").textContent = portionText();
    const [less, more] = box.querySelectorAll("button");
    less.disabled = portions <= 1; more.disabled = portions >= MAX_PORTIONS;
    if (b.disabled) (b === less ? more : less).focus({ preventScroll: true });   // погасшая кнопка теряет фокус
    refresh();
  });

  window.SHELF = {
    KEYS, isAlc, BASICS, clean, apply, diff, stored, store, changed, change, recipe, buyBtn, has, inBuy, mode,
    get bar() { return view().sel; }, get buy() { return view().buy; },
    /** Новое окно коктейля всегда начинаем с одной порции. */
    reset() { portions = 1; },
    on: f => listeners.add(f),
  };
})();
