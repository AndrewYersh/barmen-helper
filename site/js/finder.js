/* Поиск коктейлей: строка с подсказками, панель тегов и выбранные фильтры. Один и тот же на главной и в «Моём баре».
   Страница даёт элементы с id q, suggest, tagPanel, active, clear, count и функцию pool(): среди каких коктейлей ищем.
   Подключается после common.js и до скрипта страницы. */
(function () {
  const { DATA, esc, plain, GROUPS, STRENGTH_ORDER, tagClass, tagText, openCocktail, sheet,
          t, L, term, ingName, rawName, title, subtitle, cmp, plural, keepFocus } = window.BAR;
  const $ = id => document.getElementById(id);
  const EXTRA_MIN = 3;       // доп. теги показываем, если встречаются не реже N раз
  const EXTRA_VISIBLE = 14;  // сколько доп. тегов видно до «показать все»
  const GROUP_VISIBLE = 7;   // столько тегов группы видно на главной с компьютера
  const ZERO = "безалкогольный", ZERO_WORDS = "без алкоголя alcohol free";
  const ANY = ["strength", "base"];   // у коктейля такой тег один, поэтому внутри группы хватает любого из выбранных

  const tagsOf = c => {
    const out = new Set();
    for (const [g, def] of Object.entries(GROUPS)) for (const v of def.get(c)) if (v) out.add(g + ":" + v);
    return out;
  };
  /** Коктейль, подготовленный к поиску. Считаем один раз; своя версия после правки приходит новым объектом. */
  const cache = new WeakMap();
  function item(c) {
    let it = cache.get(c);
    if (it) return it;
    const glue = n => n.replace(/ /g, "");                     // «б52» и «олдфешен»: названия ищем ещё и слитно
    const names = [plain(c.name_ru), plain(c.name_en)];
    const vars = (c.variations || []).map(v => ({ v, n: plain(v.name_ru) + " | " + plain(v.name_en) }));
    const name = [...names, ...names.map(glue)].join(" | ");
    const own = name + " | " + plain([                         // ищем и по-русски, и на текущем языке
      c.family, c.base_spirit, c.strength, c.glass, c.method, ...c.flavor, ...c.occasion, ...c.extra,
      ...[c.family, c.base_spirit, c.strength, c.glass, c.method, ...c.flavor, ...c.occasion, ...c.extra].map(term),
      ...(c.strength === ZERO ? [ZERO_WORDS, "0%"] : []),
      ...c.ingredients.flatMap(i => [i.name, rawName(i), ...i.canon.flatMap(n => [n, ingName(n), ...((DATA.ingredients[n] || {}).aliases || [])])]),
    ].join(" | "));
    cache.set(c, it = { c, tags: tagsOf(c), names, name, own, vars, hay: [own, ...vars.map(x => x.n + " | " + glue(x.n))].join(" | ") });
    return it;
  }
  /** Расстояние Левенштейна: сколько букв отделяет одно слово от другого. */
  function lev(a, b) {
    let p = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]));
      p = c;
    }
    return p[b.length];
  }
  const items = DATA.cocktails.map(item);

  // все значения тегов по группам, с частотой
  const allTags = {};
  for (const g of Object.keys(GROUPS)) {
    const cnt = new Map();
    for (const it of items) for (const v of GROUPS[g].get(it.c)) if (v) cnt.set(v, (cnt.get(v) || 0) + 1);
    let list = [...cnt.entries()].sort((a, b) => b[1] - a[1] || cmp(term(a[0]), term(b[0])));
    if (g === "strength") list.sort((a, b) => STRENGTH_ORDER.indexOf(a[0]) - STRENGTH_ORDER.indexOf(b[0]));
    if (g === "extra") list = list.filter(([, n]) => n >= EXTRA_MIN);
    allTags[g] = list.map(([v]) => v);
  }
  // для подсказок — все теги, включая редкие доп.
  const suggestTags = [];
  for (const g of Object.keys(GROUPS)) {
    const seen = new Set();
    for (const it of items) for (const v of GROUPS[g].get(it.c)) if (v && !seen.has(v)) {
      seen.add(v); suggestTags.push({ g, v, n: plain(tagText(g, v) + " " + v + (v === ZERO ? " " + ZERO_WORDS : "")) });
    }
  }

  const knownTags = new Set(suggestTags.map(x => x.g + ":" + x.v));

  /** onChange вызываем, когда поменялся запрос или теги. hideEmpty прячет теги, по которым ничего нет. */
  window.FINDER = function ({ pool, onChange, hideEmpty = false }) {
    const selected = new Set();   // "group:value"
    let query = "";
    const expanded = new Set();     // группы, раскрытые целиком
    // на телефоне панель тегов превращается в шторку по кнопке «Фильтры»
    const filters = sheet($("tagPanel"), { title: t("filters.title"), cls: "sheet-tags" });

    /* ---------- фильтрация ---------- */
    let wordsOf = null, ws0 = [];           // слова запроса спрашиваем для каждого коктейля, а разбираем один раз
    const words = () => { if (wordsOf !== query) { wordsOf = query; ws0 = plain(query).split(" ").filter(Boolean); } return ws0; };
    /** skip: группа, теги которой не учитываем (для счётчиков внутри неё). */
    function matches(c, skip, ws = words()) {
      const it = item(c);
      for (const k of selected) if (!it.tags.has(k) && !ANY.includes(k.split(":")[0])) return false;
      for (const g of ANY) {
        const on = g === skip ? [] : [...selected].filter(k => k.startsWith(g + ":"));
        if (on.length && !on.some(k => it.tags.has(k))) return false;
      }
      return ws.every(w => it.hay.includes(w));
    }
    /** Насколько запрос похож на название: 0 совпало целиком, 1 название с него начинается или это имя вариации, 2 есть в названии,
        3 нет, 4 слова есть только у вариации. */
    function score(c) {
      const it = item(c), ws = words(), q = ws.join(" ");
      if (!ws.length) return 3;
      if (!ws.every(w => it.name.includes(w)))
        return it.vars.some(x => x.n.split(" | ").includes(q)) ? 1 : ws.every(w => it.own.includes(w)) ? 3 : 4;
      return it.names.includes(q) ? 0 : it.names.some(n => n.startsWith(q)) ? 1 : 2;
    }
    /** Вариация, из-за которой коктейль попал в выдачу: в самом рецепте таких слов нет. */
    function via(c) {
      const it = item(c), ws = words();
      if (!ws.length || !it.vars.length || ws.every(w => it.own.includes(w))) return "";
      const x = it.vars.find(x => ws.every(w => x.n.includes(w)));
      return x ? title(x.v) : "";
    }
    /** Названия, похожие на запрос с опечаткой. Ищем там же, где и коктейли. */
    function similar() {
      const q = plain(query).replace(/ /g, ""), max = Math.max(1, Math.floor(q.length / 5)), best = new Map();
      if (q.length < 3) return [];
      const add = (name, ...forms) => {
        for (const n of forms) {
          const s = plain(n).replace(/ /g, "");
          if (Math.abs(s.length - q.length) > max) continue;
          const d = lev(q, s);
          if (d <= max && !(best.get(name) <= d)) best.set(name, d);
        }
      };
      for (const c of pool()) for (const x of [c, ...(c.variations || [])]) add(title(x), x.name_ru, x.name_en);
      for (const n of Object.keys(DATA.ingredients)) add(ingName(n), n, ingName(n), ...(DATA.ingredients[n].aliases || []));
      for (const x of suggestTags) add(tagText(x.g, x.v), x.v, tagText(x.g, x.v));
      const seen = new Set();                     // «Олд Фэшн» это и коктейль, и тег
      return [...best].sort((a, b) => a[1] - b[1]).map(x => x[0]).filter(n => !seen.has(plain(n)) && seen.add(plain(n)))
        .filter(n => pool().some(c => matches(c, null, plain(n).split(" ")))).slice(0, 3);   // не советуем то, что тоже ничего не найдёт
    }
    /** Пустая выдача: похожие названия или совет, что убрать. */
    function emptyHTML(hint) {
      const near = similar();
      return `<div class="empty"><b>${t("results.empty.title")}</b>${near.length
        ? `${t("results.near")} ${near.map(n => `<button type="button" class="tag" data-near="${esc(n)}">${esc(n)}</button>`).join(" ")}`
        : hint}</div>`;
    }
    const sorted = list => list.map(c => [score(c), c]).sort((a, b) => a[0] - b[0] || cmp(title(a[1]), title(b[1]))).map(x => x[1]);

    /* ---------- отрисовка ---------- */
    function renderPanel(current) {
      let html = "";
      for (const [g, def] of Object.entries(GROUPS)) {
        const count = new Map();
        const any = ANY.includes(g);
        // в группах «любой из выбранных» число показывает, сколько будет, если выбрать только этот тег
        for (const it of any ? pool().filter(c => matches(c, g)).map(item) : current) for (const k of it.tags) count.set(k, (count.get(k) || 0) + 1);
        const vals = allTags[g].filter(v => !hideEmpty || selected.has(g + ":" + v) || count.get(g + ":" + v));
        if (!vals.length) continue;
        const lim = !hideEmpty && !filters.mobile ? GROUP_VISIBLE : g === "extra" ? EXTRA_VISIBLE : Infinity;
        const chips = vals.map((v, i) => {
          const key = g + ":" + v, on = selected.has(key), n = on && !any ? current.length : count.get(key) || 0;
          if (!expanded.has(g) && vals.length > lim + 1 && i >= lim && !on) return "";
          return `<button type="button" class="tag ${tagClass(g, v)} ${on ? "on" : ""} ${!on && n === 0 ? "off" : ""}"
                    data-key="${esc(key)}" aria-pressed="${on}">${esc(tagText(g, v))}<span class="n">${n}</span></button>`;
        }).join("");
        const more = vals.length > lim + 1
          ? `<button type="button" class="more-btn" data-more="${g}" aria-expanded="${expanded.has(g)}">${expanded.has(g) ? t("tags.less") : t("tags.more", { n: vals.length })}</button>` : "";
        html += `<div class="tag-group"><div class="tag-group-title">${def.title}</div>
                 <div class="tag-list">${chips}${more}${def.note ? `<span class="tag-note">${esc(def.note)}</span>` : ""}</div></div>`;
      }
      const back = keepFocus($("tagPanel"));
      $("tagPanel").innerHTML = html;
      back();
    }
    function renderActive(n) {
      const chips = [...selected].map(key => {
        const [g, v] = key.split(/:(.*)/s);
        return `<button type="button" class="tag on ${tagClass(g, v)}" data-key="${esc(key)}" title="${t("tags.remove")}">${esc(tagText(g, v))}</button>`;
      });
      if (query.trim()) chips.unshift(`<button type="button" class="tag on g-extra" data-query title="${t("tags.remove")}">${L === "ru" ? "«" : "“"}${esc(query.trim())}${L === "ru" ? "»" : "”"}</button>`);
      $("active").innerHTML = chips.join("");
      $("clear").hidden = chips.length === 0;
      $("count").textContent = `${n} ${plural(n, ["коктейль", "коктейля", "коктейлей"], ["cocktail", "cocktails"])}`;
    }
    const label = () => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>
        ${t("filters.title")}${selected.size ? `<span class="badge">${selected.size}</span>` : ""}`;
    const live = document.createElement("span");      // число найденного для программ чтения с экрана
    live.className = "sr-only"; live.setAttribute("role", "status");
    $("q").after(live);
    let liveTimer;
    function announce() {
      clearTimeout(liveTimer);
      liveTimer = setTimeout(() => { const n = $("count").textContent; if (live.textContent !== n) live.textContent = n; }, 500);
    }
    /** Показать панель и выбранные фильтры для найденного списка коктейлей. */
    function draw(list) {
      renderPanel(list.map(item));
      renderActive(list.length);
      announce();
      filters.setLabel(label());
      filters.setDone(t("filters.show", { n: list.length }));
    }

    /* ---------- подсказки в поиске ---------- */
    let hl = -1;
    const q = $("q"), box = $("suggest");
    q.setAttribute("role", "combobox"); q.setAttribute("aria-autocomplete", "list"); q.setAttribute("aria-controls", "suggest");
    q.setAttribute("aria-expanded", "false"); box.setAttribute("aria-label", t("search.aria"));
    const closeSuggest = () => {
      box.classList.remove("open"); q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); hl = -1;
    };
    function renderSuggest() {
      const ws = words(), list = pool();
      if (!ws.length) return closeSuggest();
      const have = hideEmpty ? new Set(list.flatMap(c => [...item(c).tags])) : null;
      const tagHits = suggestTags.filter(x => ws.every(w => x.n.includes(w)) && (!have || have.has(x.g + ":" + x.v))).slice(0, 8);
      const ckHits = sorted(list.filter(c => ws.every(w => item(c).name.includes(w)))).slice(0, 6);
      const varHits = list.flatMap(c => item(c).vars.map((x, i) => ({ c, i, ...x }))).filter(x => ws.every(w => x.n.includes(w))).slice(0, 4);
      const near = tagHits.length || ckHits.length || varHits.length || list.some(c => matches(c)) ? [] : similar();
      if (!tagHits.length && !ckHits.length && !varHits.length && !near.length) return closeSuggest();
      let html = near.length ? `<h6>${t("results.near")}</h6>` + near.map(n => `<button type="button" data-near="${esc(n)}">${esc(n)}</button>`).join("") : "";
      if (tagHits.length) html += `<h6>${t("suggest.tags")}</h6>` + tagHits.map(x =>
        `<button type="button" data-key="${esc(x.g + ":" + x.v)}"><span class="tag sm static ${tagClass(x.g, x.v)}">${esc(tagText(x.g, x.v))}</span>
         <span class="sub">${GROUPS[x.g].title.toLowerCase()}</span></button>`).join("");
      if (ckHits.length || varHits.length) html += `<h6>${t("suggest.cocktails")}</h6>` + ckHits.map(c =>
        `<button type="button" data-id="${esc(c.id)}">${esc(title(c))}<span class="sub">${esc(c.version ? c.tag : subtitle(c) || term(c.base_spirit))}</span></button>`).join("")
        + varHits.map(x => `<button type="button" data-id="${esc(x.c.id)}" data-var="${x.i}">${esc(title(x.v))}<span class="sub">${esc(t("suggest.var", { name: title(x.c) }))}</span></button>`).join("");
      $("suggest").innerHTML = html;
      box.querySelectorAll("button").forEach((b, i) => {
        b.id = "sg" + i; b.tabIndex = -1;
        b.setAttribute("role", "option"); b.setAttribute("aria-selected", "false");
      });
      box.querySelectorAll("h6").forEach(h => h.setAttribute("role", "presentation"));
      box.classList.add("open"); q.setAttribute("aria-expanded", "true"); q.removeAttribute("aria-activedescendant");
      hl = -1;
    }
    const setQuery = v => { clearTimeout(timer); query = $("q").value = v; };
    function pickSuggestion(btn) {
      setQuery(btn.dataset.near || "");
      if (btn.dataset.key) selected.add(btn.dataset.key);
      if (btn.dataset.id) openCocktail(btn.dataset.id);
      if (btn.dataset.var) document.querySelectorAll(".modal .variation")[btn.dataset.var].scrollIntoView({ block: "center" });
      closeSuggest();
      onChange();
    }

    /* ---------- события ---------- */
    let timer;
    $("q").addEventListener("input", e => {
      query = e.target.value;
      renderSuggest();
      clearTimeout(timer);
      timer = setTimeout(onChange, 120);
    });
    $("q").addEventListener("keydown", e => {
      const btns = $("suggest").classList.contains("open") ? [...$("suggest").querySelectorAll("button")] : [];
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!btns.length) return;
        e.preventDefault();
        hl = e.key === "ArrowDown" ? (hl + 1) % btns.length : (hl > 0 ? hl : btns.length) - 1;
        btns.forEach((b, i) => { b.classList.toggle("hl", i === hl); b.setAttribute("aria-selected", i === hl); });
        q.setAttribute("aria-activedescendant", btns[hl].id);
        btns[hl].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();      // окно коктейля забирает фокус на крестик, и этот же Enter его бы закрыл
        if (hl >= 0 && btns[hl]) pickSuggestion(btns[hl]);
        else { closeSuggest(); onChange(); }
      } else if (e.key === "Escape" && $("suggest").classList.contains("open")) {
        e.preventDefault();      // первый Escape закрывает подсказки, а поле браузер очистит по второму
        closeSuggest();
      }
    });
    $("q").addEventListener("focus", renderSuggest);
    $("q").addEventListener("blur", e => { if (e.relatedTarget && !box.contains(e.relatedTarget)) closeSuggest(); });
    document.addEventListener("click", e => { if (!$("q").parentElement.contains(e.target)) closeSuggest(); });
    $("suggest").addEventListener("click", e => {
      const b = e.target.closest("button");
      if (b) pickSuggestion(b);
    });
    $("tagPanel").addEventListener("click", e => {
      const m = e.target.closest("[data-more]");
      if (m) { const g = m.dataset.more; expanded.has(g) ? expanded.delete(g) : expanded.add(g); return onChange(); }
      const b = e.target.closest("[data-key]");
      if (!b) return;
      const k = b.dataset.key;
      selected.has(k) ? selected.delete(k) : selected.add(k);
      onChange();
    });
    $("active").addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.query !== undefined) setQuery(""); else selected.delete(b.dataset.key);
      onChange();
    });
    document.addEventListener("click", e => {
      const b = e.target.closest(".empty [data-near]");
      if (b) { setQuery(b.dataset.near); onChange(); $("q").focus({ preventScroll: true }); closeSuggest(); }
    });
    $("clear").addEventListener("click", () => { selected.clear(); setQuery(""); onChange(); });

    return {
      matches: c => matches(c), score, via, emptyHTML, sorted, draw, label,
      get mobile() { return filters.mobile; }, closeSheet: () => filters.close(),
      get active() { return selected.size > 0 || words().length > 0; },
      add(key) { selected.add(key); onChange(); },
      /** Запрос и теги для адреса страницы и обратно. */
      hash: () => ({ tags: [...selected].join(","), q: query.trim() }),
      load(h) {
        selected.clear();
        if (h.tags) h.tags.split(",").filter(k => knownTags.has(k)).forEach(k => selected.add(k));
        setQuery(h.q || "");
      },
    };
  };
})();
