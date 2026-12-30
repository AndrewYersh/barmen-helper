/* Поиск коктейлей: строка с подсказками, панель тегов и выбранные фильтры. Один и тот же на главной и в «Моём баре».
   Страница даёт элементы с id q, suggest, tagPanel, active, clear, count и функцию pool(): среди каких коктейлей ищем.
   Подключается после common.js и до скрипта страницы. */
(function () {
  const { DATA, esc, norm, GROUPS, STRENGTH_ORDER, tagClass, tagText, openCocktail, sheet,
          t, L, term, ingName, rawName, title, subtitle, cmp, plural, keepFocus } = window.BAR;
  const $ = id => document.getElementById(id);
  const EXTRA_MIN = 3;       // доп. теги показываем, если встречаются не реже N раз
  const EXTRA_VISIBLE = 14;  // сколько доп. тегов видно до «показать все»

  const tagsOf = c => {
    const out = new Set();
    for (const [g, def] of Object.entries(GROUPS)) for (const v of def.get(c)) if (v) out.add(g + ":" + v);
    return out;
  };
  /** Коктейль, подготовленный к поиску. Считаем один раз; своя версия после правки приходит новым объектом. */
  const cache = new WeakMap();
  function item(c) {
    let it = cache.get(c);
    if (!it) cache.set(c, it = {
      c,
      tags: tagsOf(c),
      name: norm(c.name_ru + " " + c.name_en),
      // ищем и по-русски, и на текущем языке
      hay: norm([
        c.name_ru, c.name_en, c.family, c.base_spirit, c.strength, c.glass, c.method,
        ...c.flavor, ...c.occasion, ...c.extra,
        ...[c.family, c.base_spirit, c.strength, c.glass, c.method, ...c.flavor, ...c.occasion, ...c.extra].map(term),
        ...c.ingredients.flatMap(i => [i.name, rawName(i), ...i.canon, ...i.canon.map(ingName)]),
      ].join(" | ")),
    });
    return it;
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
      seen.add(v); suggestTags.push({ g, v, n: norm(tagText(g, v) + " " + v) });
    }
  }

  const knownTags = new Set(suggestTags.map(x => x.g + ":" + x.v));

  /** onChange вызываем, когда поменялся запрос или теги. hideEmpty прячет теги, по которым ничего нет. */
  window.FINDER = function ({ pool, onChange, hideEmpty = false }) {
    const selected = new Set();   // "group:value"
    let query = "", extraExpanded = false;
    // на телефоне панель тегов превращается в шторку по кнопке «Фильтры»
    const filters = sheet($("tagPanel"), { title: t("filters.title"), cls: "sheet-tags" });

    /* ---------- фильтрация ---------- */
    const words = () => norm(query).split(/[\s,;]+/).filter(Boolean);
    function matches(c) {
      const it = item(c);
      for (const k of selected) if (!it.tags.has(k)) return false;
      return words().every(w => it.hay.includes(w));
    }
    /** Насколько запрос похож на название: 0 совпало целиком, 1 название с него начинается, 2 есть в названии, 3 нет. */
    function score(c) {
      const it = item(c), ws = words(), q = ws.join(" ");
      if (!ws.length || !ws.every(w => it.name.includes(w))) return 3;
      const names = [norm(c.name_ru), norm(c.name_en)];
      return names.includes(q) ? 0 : names.some(n => n.startsWith(q)) ? 1 : 2;
    }
    const sorted = list => list.map(c => [score(c), c]).sort((a, b) => a[0] - b[0] || cmp(title(a[1]), title(b[1]))).map(x => x[1]);

    /* ---------- отрисовка ---------- */
    function renderPanel(current) {
      let html = "";
      for (const [g, def] of Object.entries(GROUPS)) {
        const count = new Map();
        for (const it of current) for (const k of it.tags) count.set(k, (count.get(k) || 0) + 1);
        const vals = allTags[g].filter(v => !hideEmpty || selected.has(g + ":" + v) || count.get(g + ":" + v));
        if (!vals.length) continue;
        const chips = vals.map((v, i) => {
          const key = g + ":" + v, on = selected.has(key), n = on ? current.length : count.get(key) || 0;
          if (g === "extra" && !extraExpanded && i >= EXTRA_VISIBLE && !on) return "";
          return `<button type="button" class="tag ${tagClass(g, v)} ${on ? "on" : ""} ${!on && n === 0 ? "off" : ""}"
                    data-key="${esc(key)}" aria-pressed="${on}">${esc(tagText(g, v))}<span class="n">${n}</span></button>`;
        }).join("");
        const more = g === "extra" && vals.length > EXTRA_VISIBLE
          ? `<button type="button" class="more-btn" data-more>${extraExpanded ? t("tags.less") : t("tags.more", { n: vals.length })}</button>` : "";
        html += `<div class="tag-group"><div class="tag-group-title">${def.title}</div>
                 <div class="tag-list">${chips}${more}</div></div>`;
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
    /** Показать панель и выбранные фильтры для найденного списка коктейлей. */
    function draw(list) {
      renderPanel(list.map(item));
      renderActive(list.length);
      filters.setLabel(label());
      filters.setDone(t("filters.show", { n: list.length }));
    }

    /* ---------- подсказки в поиске ---------- */
    let hl = -1;
    const closeSuggest = () => $("suggest").classList.remove("open");
    function renderSuggest() {
      const ws = words(), list = pool();
      if (!ws.length) return closeSuggest();
      const have = hideEmpty ? new Set(list.flatMap(c => [...item(c).tags])) : null;
      const tagHits = suggestTags.filter(x => ws.every(w => x.n.includes(w)) && (!have || have.has(x.g + ":" + x.v))).slice(0, 8);
      const ckHits = sorted(list.filter(c => ws.every(w => item(c).name.includes(w)))).slice(0, 6);
      if (!tagHits.length && !ckHits.length) return closeSuggest();
      let html = "";
      if (tagHits.length) html += `<h6>${t("suggest.tags")}</h6>` + tagHits.map(x =>
        `<button type="button" data-key="${esc(x.g + ":" + x.v)}"><span class="tag sm static ${tagClass(x.g, x.v)}">${esc(tagText(x.g, x.v))}</span>
         <span class="sub">${GROUPS[x.g].title.toLowerCase()}</span></button>`).join("");
      if (ckHits.length) html += `<h6>${t("suggest.cocktails")}</h6>` + ckHits.map(c =>
        `<button type="button" data-id="${esc(c.id)}">${esc(title(c))}<span class="sub">${esc(c.version ? c.tag : subtitle(c) || term(c.base_spirit))}</span></button>`).join("");
      $("suggest").innerHTML = html;
      $("suggest").classList.add("open");
      hl = -1;
    }
    const setQuery = v => { clearTimeout(timer); query = $("q").value = v; };
    function pickSuggestion(btn) {
      setQuery("");
      if (btn.dataset.key) selected.add(btn.dataset.key);
      if (btn.dataset.id) openCocktail(btn.dataset.id);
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
        btns.forEach((b, i) => b.classList.toggle("hl", i === hl));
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
    document.addEventListener("click", e => { if (!$("q").parentElement.contains(e.target)) closeSuggest(); });
    $("suggest").addEventListener("click", e => {
      const b = e.target.closest("button");
      if (b) pickSuggestion(b);
    });
    $("tagPanel").addEventListener("click", e => {
      if (e.target.closest("[data-more]")) { extraExpanded = !extraExpanded; return onChange(); }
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
    $("clear").addEventListener("click", () => { selected.clear(); setQuery(""); onChange(); });

    return {
      matches, score, sorted, draw, label,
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
