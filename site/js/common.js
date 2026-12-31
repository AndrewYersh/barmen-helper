/* Общие функции для всех страниц: данные, плейсхолдеры, модальное окно. */
(function () {
  const DATA = window.BAR_DATA;
  const MOBILE = window.matchMedia("(max-width: 760px), (max-height: 500px)");
  const I = window.I18N || { lang: "ru", t: k => k, plural: (n, ru) => ru[2] };
  const t = I.t;
  const L = I.lang;
  if (!DATA) {
    document.body.innerHTML = `<p style="padding:40px;color:#f2e8da">${t("nodata")}</p>`;
    throw new Error("BAR_DATA missing");
  }

  /* ---------- перевод данных (русский — исходный язык, при отсутствии перевода показываем его) ---------- */
  const RU = L === "ru";
  // имена и id приходят и из чужих подборок: без прототипа слово «constructor» не найдётся там, где его нет
  const plainMap = o => Object.assign(Object.create(null), o);
  DATA.ingredients = plainMap(DATA.ingredients);
  DATA.substitutions = plainMap(DATA.substitutions);
  const terms = plainMap((DATA.terms || {})[L]);
  const term = v => (!RU && terms[v]) || v;                                   // теги, бокал, метод, единицы…
  const ingName = n => (!RU && ((DATA.ingredients[n] || {}).i18n || {})[L]) || n;  // базовый ингредиент
  const rawName = i => (!RU && (i.i18n || {})[L]) || i.name;                 // ингредиент в рецепте
  const field = (o, f) => (!RU && ((o.i18n || {})[L] || {})[f]) || o[f];    // текстовое поле коктейля/вариации
  const title = c => RU ? c.name_ru : (c.name_en || c.name_ru);
  const subtitle = c => RU ? c.name_en : "";
  const cmp = (a, b) => String(a).localeCompare(String(b), L);
  const byId = plainMap(Object.fromEntries(DATA.cocktails.map(c => [c.id, c])));

  const esc = s => String(s ?? "").replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  /** Обрезать строку, не оставив на конце половинку эмодзи: такой текст сервер не примет. */
  const cut = (s, n) => String(s ?? "").slice(0, n).replace(/[\uD800-\uDBFF]$/, "");
  /** Крепость «37,5–47%»: в данных запятая, в остальных языках точка. */
  const abvText = v => (RU ? v : String(v || "").replace(/,/g, "."));

  /* ---------- группы тегов ---------- */
  const GROUPS = {
    flavor:   { title: t("group.flavor"),   cls: "g-flavor",   get: c => c.flavor },
    strength: { title: t("group.strength"), cls: "g-strength", get: c => [c.strength] },
    occasion: { title: t("group.occasion"), cls: "g-occasion", get: c => c.occasion },
    base:     { title: t("group.base"),     cls: "g-base",     get: c => [c.base_spirit] },
    extra:    { title: t("group.extra"),    cls: "g-extra",    get: c => c.extra },
    free:     { title: t("group.free"),     cls: "g-free",     get: c => freeOf(c), note: t("free.note") },
  };
  /* ---------- чего в коктейле нет: теги «без яйца», «без молочного», «без орехов» ----------
     Необязательный ингредиент и украшение тоже считаем: лучше не показать лишнего, чем обещать зря. */
  const CONTAINS = {
    egg:  [["Яйцо", "Яичный белок", "Яичный ликёр", "Мороженое"], /яйц|желт|белок/],
    milk: [["Молоко", "Сливки", "Сгущённое молоко", "Сливочный ликёр", "Сливочное масло", "Мороженое", "Якульт", "Шоколад"], /сливк|молок|шоколад(?!ный ободок)/],
    nuts: [["Амаретто", "Оршад", "Миндальный ликёр", "Ореховый ликёр", "Фалернум"], /миндал|(?<!мускатный )орех/],
  };
  function freeOf(c) {
    if (c.drink || !c.ingredients.every(i => i.canon.length && i.canon.every(n => DATA.ingredients[n]))) return [];   // про незнакомый ингредиент ничего не обещаем
    const has = new Set(c.ingredients.flatMap(i => [...i.canon, ...(i.alt || [])])), g = String(c.garnish || "").toLowerCase();
    return Object.keys(CONTAINS).filter(k => !CONTAINS[k][0].some(n => has.has(n)) && !CONTAINS[k][1].test(g));
  }
  const STRENGTH_ORDER = ["безалкогольный", "лёгкий", "средний", "крепкий"];
  const STRENGTH_CLS = plainMap({ "безалкогольный": "st-zero", "лёгкий": "st-light", "средний": "st-medium", "крепкий": "st-strong" });
  const tagClass = (g, v) => GROUPS[g].cls + (g === "strength" ? " " + (STRENGTH_CLS[v] || "") : "");
  const tagText = (g, v) => g === "free" ? t("free." + v) : g === "strength" && v === "безалкогольный" ? t("strength.zero") : term(v);

  /* ---------- категории ингредиентов ---------- */
  const CAT_COLORS = ["#e0a458", "#c8743f", "#d9694a", "#b5708f", "#8f6a4a", "#e6c55a",
                      "#d8a0c0", "#7fb3a6", "#e8d8bc", "#7fa35a", "#a99bc7", "#8aa0b8"];
  const catColor = cat => CAT_COLORS[Math.max(0, DATA.categories.indexOf(cat)) % CAT_COLORS.length];
  const ingCategory = name => (DATA.ingredients[name] || {}).category || "";

  /* ---------- иллюстрация: силуэт бокала с деталями ---------- */
  // rim — [левый x, правый x, y] ободка; level — уровень жидкости; hl — блик на стекле
  const SHAPES = {
    coupe:     { body: "M14 30 Q14 70 50 72 Q86 70 86 30 Z", extra: "M50 72 L50 122 M30 124 L70 124", level: 40,
                 rim: [14, 86, 30], hl: "M22 37 Q24 55 35 63", stem: true },
    martini:   { body: "M10 26 L50 78 L90 26 Z", extra: "M50 78 L50 122 M30 124 L70 124", level: 38,
                 rim: [10, 90, 26], hl: "M21 34 L37 55", stem: true },
    rocks:     { body: "M20 56 L80 56 L76 124 L24 124 Z", extra: "", level: 72,
                 rim: [20, 80, 56], hl: "M27 64 L29 114" },
    highball:  { body: "M30 18 L70 18 L68 124 L32 124 Z", extra: "", level: 34,
                 rim: [30, 70, 18], hl: "M36 26 L38 112" },
    flute:     { body: "M37 16 Q35 70 50 88 Q65 70 63 16 Z", extra: "M50 88 L50 122 M34 124 L66 124", level: 30,
                 rim: [37, 63, 16], hl: "M42 24 Q41 52 46 72", stem: true },
    hurricane: { body: "M33 16 Q22 48 38 70 Q26 96 34 114 L66 114 Q74 96 62 70 Q78 48 67 16 Z", extra: "M40 124 L60 124 M50 114 L50 124",
                 level: 32, rim: [33, 67, 16], hl: "M38 24 Q31 46 41 66" },
    wine:      { body: "M27 16 Q22 64 50 72 Q78 64 73 16 Z", extra: "M50 72 L50 122 M30 124 L70 124", level: 38,
                 rim: [27, 73, 16], hl: "M33 24 Q31 48 40 61", stem: true },
    mug:       { body: "M24 34 L72 34 L70 124 L26 124 Z", extra: "M72 52 Q92 54 90 78 Q88 100 71 100", level: 46,
                 rim: [24, 72, 34], hl: "M31 42 L33 114" },
    shot:      { body: "M34 74 L66 74 L63 124 L37 124 Z", extra: "", level: 82,
                 rim: [34, 66, 74], hl: "M40 82 L41 117" },
    beer:      { body: "M28 16 L72 16 L65 124 L35 124 Z", extra: "", level: 30, foam: true,
                 rim: [28, 72, 16], hl: "M34 26 L39 112" },
  };
  const GLASS_RULES = [
    [/мартини/, "martini"], [/маргарит|купе|коктейльн/, "coupe"], [/олд фэшн|рокс/, "rocks"],
    [/хайбол|коллинз|высокий стакан/, "highball"], [/флюте|шампанск/, "flute"],
    [/харрикейн|тики|кокос/, "hurricane"], [/шот/, "shot"], [/пивн|пинта|бутылка пива/, "beer"],
    [/кружк|чашк|чаша|джулеп|ирландск/, "mug"],
    [/винн|баллон|кувшин|бокал/, "wine"],
  ];
  function glassShape(glass) {
    const first = String(glass || "").toLowerCase().split(/ или | \+ /)[0];
    for (const [re, s] of GLASS_RULES) if (re.test(first)) return s;
    return "coupe";
  }
  function liquidColor(c) {
    if (c.drink) return c.color || layerColor(c.name_ru);     // напиток из дневника (drinks.js)
    const ing = c.ingredients.flatMap(i => i.canon).join(" ");
    const f = new Set(c.flavor);
    if (/Блю кюрасао/.test(ing)) return "#3f86d8";
    if (/Кампари|Апероль/.test(ing)) return "#d8452c";
    if (/Мятный ликёр/.test(ing)) return "#5fbf7a";
    if (f.has("кофейный") || f.has("шоколадный")) return "#5a3420";
    if (/Томатный сок/.test(ing) || f.has("ягодный") || f.has("вишнёвый")) return "#b3344c";
    if (f.has("сливочный")) return "#eadbc0";
    if (f.has("тропический")) return "#ee9442";
    if (f.has("мятный") || f.has("травяной") && !f.has("горький")) return "#9cbf63";
    if (f.has("игристый")) return "#ecd98e";
    if (f.has("цитрусовый") && !f.has("древесный")) return "#e8c95c";
    return "#c8843f";
  }
  // цвет отдельного ингредиента — для слоистых шотов
  function layerColor(name) {
    const n = name.toLowerCase();
    if (/кофе|стаут|какао|ягермайстер/.test(n)) return "#4a2a18";
    if (/сливоч|сливки|ирис/.test(n)) return "#e6d3b3";
    if (/блю/.test(n)) return "#3f86d8";
    if (/гренадин|вишн|ягод|кассис|малин/.test(n)) return "#b0243a";
    if (/мят|шартрез|абсент|дын/.test(n)) return "#6fb24f";
    if (/самбук|водк|джин|граппа|текил/.test(n)) return "#efe9dc";
    if (/шампан|игрист|пиво|персик|банан/.test(n)) return "#ecd98e";
    return "#e09a3c";
  }

  const LINE = 'stroke="#efe3d1" stroke-opacity=".7"';
  const BUBBLY = /Содовая|Тоник|Игристое вино|Шампанское|Кола|Имбирное пиво|Имбирный эль|Лимонад|Биттер-лимон|Сидр|Пиво/;
  const CITRUS = [[/лайм/, "#a6cf4f"], [/грейпфрут/, "#f08a6a"], [/апельсин/, "#f0a040"], [/лимон/, "#f0d34a"]];
  const citrusColor = g => (CITRUS.find(([re]) => re.test(g)) || [0, "#f0d34a"])[1];

  /** Детали иллюстрации, выведенные из рецепта. */
  function features(c) {
    const g = String(c.garnish || "").toLowerCase();
    const raw = c.ingredients.map(i => i.name.toLowerCase()).join(" | ");
    const canon = c.ingredients.flatMap(i => i.canon);
    const ice = String(c.ice || "").toLowerCase().split(" / ")[0];
    const method = String(c.method || "").toLowerCase();
    const family = String(c.family || "");
    // украшение, упомянутое первым, — в приоритете («долька или цедра» → долька)
    const firstOf = (...res) => Math.min(...res.map(re => { const m = g.search(re); return m < 0 ? 1e9 : m; }));
    const wheelAt = firstOf(/(долька|кружок|ломтик|половинка|колесо)[^,]*(лайм|лимон|апельсин|грейпфрут)|(лайм|лимон|апельсин|грейпфрут)[а-я]* (долька|кружок)/);
    const twistAt = firstOf(/цедр|спирал/);
    return {
      ice: /дробл/.test(ice) ? "crushed" : /больш/.test(ice) ? "big" : /кубик/.test(ice) ? "cubes" : "none",
      foam: canon.includes("Яичный белок") || /флип/i.test(family) || /драй-шейк/.test(method),
      bubbles: c.flavor.includes("игристый") || canon.some(n => BUBBLY.test(n)),
      layers: /слои|лэйер|флоат|пусс/.test(method) && c.ingredients.length >= 2
        ? c.ingredients.map(i => layerColor(i.canon[0] || i.name)) : null,
      cream: /взбит/.test(raw) || /сливк/.test(g),
      rim: /ободк/.test(raw) || /ободок/.test(g)
        ? (/чили|тахин/.test(raw + g) ? "#e0866a" : /сахар/.test(raw + " " + g) && !/соль|солян/.test(raw + " " + g) ? "#f3e2b8" : "#f6f1e6")
        : null,
      tiki: /тики/i.test(family) || /тики|харрикейн/.test(String(c.glass).toLowerCase()),
      hot: /горяч/i.test(family) || /нагрев/.test(method),
      wheel: wheelAt < 1e9 && wheelAt <= twistAt ? citrusColor(g.slice(wheelAt)) : null,
      twist: twistAt < 1e9 && twistAt < wheelAt ? citrusColor(g.slice(twistAt)) : null,
      cherry: /вишн/.test(g), olive: /оливк/.test(g),
      mint: /мят|базилик/.test(g), pineapple: /ананас/.test(g),
      cucumber: /огур/.test(g), berry: /клубник|малин|ягод/.test(g),
      dust: /мускат|кориц|шоколад|какао/.test(g) && !/палочк/.test(g),
      stick: /палочк[а-я]* кориц/.test(g),
      beans: /кофейн[а-я]* зерн/.test(g),
    };
  }

  // маленький «рандом» по id коктейля — чтобы осколки льда и пузырьки не были одинаковыми
  function rng(seed) {
    let h = 2166136261;
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 1000) / 1000;
  }

  let svgSeq = 0;
  /** SVG-иллюстрация коктейля. opts.mini — упрощённая версия для значков 28px. */
  function glassSVG(c, opts = {}) {
    const s = SHAPES[glassShape(c.glass)];
    const f = features(c);
    const col = liquidColor(c);
    const id = "gl" + (++svgSeq);
    const rand = rng(c.id || "x");
    const [xl, xr, ry] = s.rim;
    const w = xr - xl, cx = (xl + xr) / 2;
    const lv = s.level;
    const bottom = 124;
    const parts = { inside: "", above: "" };

    // жидкость: слои или градиент
    let liquid;
    if (f.layers) {
      const h = (bottom - lv) / f.layers.length;
      liquid = f.layers.map((lc, i) =>
        `<rect x="0" y="${(bottom - h * (i + 1)).toFixed(1)}" width="100" height="${(h + .5).toFixed(1)}" fill="${lc}" opacity=".92"/>`).join("")
        + f.layers.slice(1).map((_, i) =>
          `<rect x="0" y="${(bottom - h * (i + 1)).toFixed(1)}" width="100" height=".8" fill="rgba(255,255,255,.25)"/>`).join("");
    } else {
      liquid = `<rect x="0" y="${lv}" width="100" height="140" fill="url(#${id}g)"/>`;
    }

    // лёд
    if (f.ice === "cubes" || f.ice === "big") {
      const big = f.ice === "big";
      const size = Math.min(big ? 30 : 17, w * (big ? .5 : .3));
      const n = big ? 1 : (w > 45 ? 3 : 2);
      for (let i = 0; i < n; i++) {
        const x = big ? cx - size / 2 : cx - (n * size * .8) / 2 + i * size * .8 + (rand() - .5) * 3;
        const y = lv + 2 + (i % 2) * size * .55 + rand() * 3;
        const rot = ((rand() - .5) * 24).toFixed(1);
        parts.inside += `<g transform="rotate(${rot} ${(x + size / 2).toFixed(1)} ${(y + size / 2).toFixed(1)})">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="${big ? 4 : 3}"
            fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.4)" stroke-width="1"/>
          <path d="M${(x + 3).toFixed(1)} ${(y + 4).toFixed(1)} l${(size * .35).toFixed(1)} 0" stroke="rgba(255,255,255,.45)" stroke-width="1.2" stroke-linecap="round"/></g>`;
      }
    } else if (f.ice === "crushed") {
      const n = opts.mini ? 6 : 22;
      for (let i = 0; i < n; i++) {
        const x = xl + 3 + rand() * (w - 6), y = lv - 4 + rand() * 30, r = 1.6 + rand() * 2.4;
        parts.inside += `<path d="M${(x - r).toFixed(1)} ${y.toFixed(1)} l${r.toFixed(1)} ${(-r).toFixed(1)} l${r.toFixed(1)} ${(r * .8).toFixed(1)} l${(-r * .6).toFixed(1)} ${(r * .9).toFixed(1)} Z"
          fill="rgba(255,255,255,${(.22 + rand() * .25).toFixed(2)})"/>`;
      }
    }

    // текстура
    if (f.bubbles && !opts.mini) {
      for (let i = 0; i < 7; i++) {
        const x = cx - w * .3 + rand() * w * .6, y = lv + 6 + rand() * (bottom - lv - 12);
        parts.inside += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1 + rand() * 1.1).toFixed(1)}" fill="none" stroke="rgba(255,255,255,.6)" stroke-width=".8"/>`;
      }
    }
    if (f.foam || s.foam) {
      parts.inside += `<rect x="0" y="${lv - 1}" width="100" height="${s.foam ? 10 : 7}" fill="#f3ead6" opacity=".9"/>`;
      if (!opts.mini) for (let i = 0; i < 5; i++)
        parts.inside += `<circle cx="${(xl + 4 + rand() * (w - 8)).toFixed(1)}" cy="${(lv + 1 + rand() * 4).toFixed(1)}" r=".9" fill="rgba(160,130,100,.35)"/>`;
    }
    if (f.cream) parts.inside += `<rect x="0" y="${lv - 1}" width="100" height="11" fill="#f6eedf"/>
      <path d="M0 ${lv + 10} Q25 ${lv + 13} 50 ${lv + 10} T100 ${lv + 10}" stroke="rgba(200,170,130,.5)" stroke-width="1" fill="none"/>`;
    if (!opts.mini && f.dust) for (let i = 0; i < 7; i++)
      parts.inside += `<circle cx="${(cx - w * .25 + rand() * w * .5).toFixed(1)}" cy="${(lv + rand() * 3).toFixed(1)}" r="${(.7 + rand() * .6).toFixed(1)}" fill="#7a4a28"/>`;
    if (!opts.mini && f.beans) for (let i = 0; i < 3; i++)
      parts.inside += `<ellipse cx="${(cx - 6 + i * 6).toFixed(1)}" cy="${lv + 2}" rx="2.4" ry="1.6" fill="#3a2214" transform="rotate(${i * 25 - 20} ${cx - 6 + i * 6} ${lv + 2})"/>`;

    // блик на стекле
    const highlight = `<path d="${s.hl}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="${opts.mini ? 3 : 2.4}" stroke-linecap="round"/>`;

    if (!opts.mini) {
      // ободок соль/сахар
      if (f.rim) parts.above += `<path d="M${xl + 1.5} ${ry + 2.2} L${xr - 1.5} ${ry + 2.2}" stroke="${f.rim}" stroke-width="4.6" stroke-dasharray="1.6 1.1" opacity=".95"/>
        <path d="M${xl + 3} ${ry + 5.6} L${xr - 3} ${ry + 5.6}" stroke="${f.rim}" stroke-width="1.6" stroke-dasharray=".8 3.2" stroke-linecap="round" opacity=".8"/>`;
      // пар
      if (f.hot) parts.above += [0, 1, 2].map(i => {
        const x = cx - 10 + i * 10;
        return `<path d="M${x} ${ry - 4} q-4 -6 0 -12 q4 -6 0 -12" fill="none" stroke="#efe3d1" stroke-opacity="${.32 - i * .06}" stroke-width="1.8" stroke-linecap="round"/>`;
      }).join("");
      // тики: трубочка и зонтик
      if (f.tiki) {
        parts.above += `<path d="M${xr - 9} ${lv + 14} L${xr + 5} ${ry - 26}" stroke="#d9694a" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M${xr - 9} ${lv + 14} L${xr + 5} ${ry - 26}" stroke="#fff" stroke-opacity=".35" stroke-width="1" stroke-dasharray="3 4"/>`;
        const ux = xl + 6, uy = ry - 16;
        parts.above += `<path d="M${ux + 9} ${ry + 10} L${ux} ${uy}" stroke="#c9b27c" stroke-width="1.4"/>
          <g transform="rotate(-18 ${ux} ${uy})">
            <path d="M${ux - 13} ${uy} Q${ux} ${uy - 14} ${ux + 13} ${uy} Z" fill="#7fb3a6"/>
            <path d="M${ux - 13} ${uy} Q${ux - 4} ${uy - 13} ${ux} ${uy - 10} L${ux} ${uy} Z" fill="#e0a458"/>
            <path d="M${ux} ${uy - 10} Q${ux + 6} ${uy - 11} ${ux + 13} ${uy} L${ux + 5} ${uy} Z" fill="#d9694a" opacity=".85"/></g>`;
      }
      // украшения
      const rr = Math.max(6, Math.min(9.5, w * .16));
      if (f.wheel) {
        const wx = xr - rr * .35, wy = ry - rr * .35;
        parts.above += `<g><circle cx="${wx}" cy="${wy}" r="${rr}" fill="${f.wheel}"/>
          <circle cx="${wx}" cy="${wy}" r="${rr - 1.8}" fill="#fbf3d2" opacity=".55"/>
          ${[0, 60, 120].map(a => `<path d="M${wx - (rr - 2) * Math.cos(a * Math.PI / 180)} ${wy - (rr - 2) * Math.sin(a * Math.PI / 180)} L${wx + (rr - 2) * Math.cos(a * Math.PI / 180)} ${wy + (rr - 2) * Math.sin(a * Math.PI / 180)}" stroke="${f.wheel}" stroke-width="1"/>`).join("")}
          <circle cx="${wx}" cy="${wy}" r="${rr}" fill="none" stroke="rgba(0,0,0,.25)" stroke-width=".8"/></g>`;
      }
      if (f.twist) {
        const tx = xl + 4, ty = ry - 1;
        parts.above += `<path d="M${tx} ${ty} c2 -8 10 -9 11 -3 c1 6 -8 7 -6 1 c1.6 -5 9 -6 12 -1" fill="none" stroke="${f.twist}" stroke-width="2.6" stroke-linecap="round"/>`;
      }
      if (f.pineapple) {
        const px = f.wheel ? xl + 2 : xr - 4, py = ry;
        parts.above += `<path d="M${px - 8} ${py + 2} L${px + 8} ${py + 2} L${px} ${py - 10} Z" fill="#f1c94a" stroke="#c99a2a" stroke-width=".8"/>
          <path d="M${px - 3} ${py - 9} l-3 -8 M${px} ${py - 10} l0 -9 M${px + 3} ${py - 9} l3 -8" stroke="#6fae4f" stroke-width="2" stroke-linecap="round"/>`;
      }
      if (f.cucumber) {
        const kx = f.wheel ? xl + 4 : xr - 3, ky = ry - 3;
        parts.above += `<circle cx="${kx}" cy="${ky}" r="${rr * .85}" fill="#cfe5a2" stroke="#5e8f3a" stroke-width="1.6"/>
          <circle cx="${kx}" cy="${ky}" r="1.3" fill="#9bbf6a"/>`;
      }
      if (f.cherry || f.olive) {
        const x1 = xl + w * .25, y1 = ry - 16, x2 = cx + w * .1, y2 = Math.min(lv + 8, bottom - 8);
        const fx = (x1 + x2) / 2 + 2, fy = (y1 + y2) / 2 + 4;
        parts.above += `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="#c9b27c" stroke-width="1.4" stroke-linecap="round"/>`;
        parts.inside += f.cherry
          ? `<circle cx="${fx}" cy="${fy}" r="4.6" fill="#a8172f"/><circle cx="${fx - 1.4}" cy="${fy - 1.5}" r="1.2" fill="#fff" opacity=".5"/>`
          : `<ellipse cx="${fx}" cy="${fy}" rx="5" ry="3.8" fill="#8a9a3a"/><circle cx="${fx + 2}" cy="${fy}" r="1.3" fill="#c0392b"/>`;
      }
      if (f.berry) {
        const bx = f.wheel ? xl + 6 : xr - 4, by = ry - 4;
        parts.above += `<path d="M${bx - 5} ${by - 3} Q${bx} ${by + 9} ${bx + 5} ${by - 3} Q${bx} ${by - 6} ${bx - 5} ${by - 3} Z" fill="#c8324a"/>
          <path d="M${bx - 3} ${by - 4} l3 -3 l3 3" stroke="#6fae4f" stroke-width="1.4" fill="none"/>`;
      }
      if (f.mint) {
        const mx = cx + w * .18, my = ry - 2;
        const leaves = [[-6, -8, -35], [5, -11, 30], [-2, -16, -10], [6, -3, 50]];
        parts.above += `<path d="M${mx} ${my + 6} Q${mx + 1} ${my - 6} ${mx - 1} ${my - 16}" stroke="#4f8a37" stroke-width="1.4" fill="none"/>`
          + leaves.map(([dx, dy, a]) =>
            `<ellipse cx="${mx + dx}" cy="${my + dy}" rx="4.6" ry="2.4" fill="#6fae4f" transform="rotate(${a} ${mx + dx} ${my + dy})"/>`).join("");
      }
      if (f.stick) parts.above += `<rect x="${cx + w * .1}" y="${ry - 20}" width="3.6" height="${lv - ry + 30}" rx="1.5" fill="#8a5a33" transform="rotate(14 ${cx + w * .1} ${ry})"/>`;
    }

    return `<svg viewBox="${opts.mini ? "4 12 92 116" : "-8 -18 116 158"}" aria-hidden="true">
      <defs>
        <clipPath id="${id}"><path d="${s.body}"/></clipPath>
        <linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="${col}" stop-opacity=".95"/>
          <stop offset="1" stop-color="${col}" stop-opacity=".62"/></linearGradient>
      </defs>
      <g clip-path="url(#${id})">
        ${liquid}${parts.inside}
        ${f.layers ? "" : `<rect x="0" y="${lv}" width="100" height="1.6" fill="rgba(255,255,255,.35)"/>`}
        ${highlight}
      </g>
      <path d="${s.body}" fill="rgba(255,255,255,.04)" ${LINE} stroke-width="2" stroke-linejoin="round"/>
      ${s.extra ? `<path d="${s.extra}" fill="none" ${LINE} stroke-width="2.2" stroke-linecap="round"/>` : ""}
      ${parts.above}
    </svg>`;
  }
  function thumbHTML(c, opts = {}) {
    const inner = c.image
      ? `<img src="${esc(c.image)}" alt="${esc(title(c))}" loading="lazy">`
      : glassSVG(c);
    const badge = opts.badge ? strengthBadge(c.strength) : "";
    const fav = opts.fav && !c.drink && !c.foreign && window.BAR.favBtn ? window.BAR.favBtn(c.id) : "";   // сердечко из account.js
    return `<div class="thumb">${inner}${badge}${fav}</div>`;
  }
  function strengthBadge(str) {
    const cls = STRENGTH_CLS[str] || "";
    if (str === "безалкогольный") return `<span class="strength-badge ${cls}">${t("badge.zero")}</span>`;
    const n = STRENGTH_ORDER.indexOf(str);
    const dots = [1, 2, 3].map(k => `<i class="${k <= n ? "f" : ""}"></i>`).join("");
    return `<span class="strength-badge ${cls}"><span class="dots">${dots}</span>${esc(term(str))}</span>`;
  }

  const UNITS = plainMap({
    "шт": [["шт", "шт", "шт"], ["pc", "pcs"]],
    "дэш": [["дэш", "дэша", "дэшей"], ["dash", "dashes"]], "капля": [["капля", "капли", "капель"], ["drop", "drops"]],
    "щепотка": [["щепотка", "щепотки", "щепоток"], ["pinch", "pinches"]], "веточка": [["веточка", "веточки", "веточек"], ["sprig", "sprigs"]],
    "шарик": [["шарик", "шарика", "шариков"], ["scoop", "scoops"]], "стакан": [["стакан", "стакана", "стаканов"], ["glass", "glasses"]],
    "ломтик": [["ломтик", "ломтика", "ломтиков"], ["slice", "slices"]], "кусок": [["кусок", "куска", "кусков"], ["piece", "pieces"]],
  });
  /** Единица рядом с числом: «3 дэша», «0,5 стакана». */
  function unitName(u, n) {
    const f = UNITS[u];
    if (!f || !(n > 0)) return term(u);
    return Number.isInteger(n) ? I.plural(n, ...f) : L === "ru" ? f[0][1] : f[1][n > 1 ? 1 : 0];
  }
  /** Количество на k порций. В своих версиях встречаются «1/2» и «30-40», а то, что числом не является, просто помечаем «× k». */
  function scaleAmount(a, k) {
    if (k === 1) return a;
    const m = /^(\d+(?:[.,]\d+)?|\d+\/[1-9]\d*)(?:(\s*[-–]\s*)(\d+(?:[.,]\d+)?))?$/.exec(a);
    if (!m) return `${a} × ${k}`;
    const one = s => {
      const [x, y = 1] = s.replace(",", ".").split("/"), v = String(Math.round(x / y * k * 100) / 100);
      return s.includes(",") ? v.replace(".", ",") : v;
    };
    return one(m[1]) + (m[3] ? m[2] + one(m[3]) : "");
  }
  function fmtAmount(i, k = 1) {
    if (!i.amount) return term(i.unit) || "";
    const a = scaleAmount(String(i.amount).trim(), k);
    const [x, y = 1] = a.split(/[-–]/).pop().trim().replace(",", ".").split("/");   // «3-4 дэша» склоняем по последнему числу
    return `${RU ? a.replace(/\./g, ",") : a} ${unitName(i.unit, x / y)}`;
  }

  /* ---------- кнопка «Назад» закрывает верхнее окно, а не страницу ----------
     Открывая окно, кладём в историю запись с его глубиной { bar: n }. onBack(close) возвращает функцию,
     которую вызываем, когда окно закрыли иначе: она убирает эту запись (leave: оставляет, т.к сейчас уйдём со страницы).
     Окно коктейля закрываем так и на компьютере (always): у него свой адрес, и «Назад» ждут именно к списку. */
  const layers = [];
  let curUrl = location.href, skipPop = 0;
  try { history.replaceState({ bar: 0 }, ""); } catch (_) { /* file:// в некоторых браузерах */ }
  function onBack(close, always) {
    if (!always && !MOBILE.matches) return () => {};
    const layer = { close };
    layers.push(layer);
    curUrl = location.href;
    // закрыв окно, браузер вернул бы прежнюю прокрутку и сбил переход к выбранному тегу. Сама страница под окном не двигалась
    history.scrollRestoration = "manual";
    history.pushState({ bar: layers.length }, "");
    history.scrollRestoration = "auto";
    return leave => {
      const i = layers.indexOf(layer);
      if (i < 0) return;
      layers.splice(i, 1);
      if (leave) return history.replaceState({ bar: layers.length }, "");
      curUrl = location.href;
      skipPop++;
      history.back();
    };
  }
  window.addEventListener("popstate", e => {
    history.scrollRestoration = "auto";
    const depth = e.state && e.state.bar;
    if (depth == null) {                          // обычный переход по ссылке с хэшем внутри страницы
      layers.length = 0; curUrl = location.href;
      return history.replaceState({ bar: 0 }, "");
    }
    if (skipPop) { skipPop--; return history.replaceState(e.state, "", curUrl); }
    if (depth >= layers.length) {                 // «вперёд» закрытое окно не возвращает
      curUrl = location.href;
      return history.replaceState({ bar: layers.length }, "");
    }
    history.replaceState(e.state, "", curUrl);    // выбранные за это время фильтры не теряем
    while (layers.length > depth) layers.pop().close();
  });

  /* ---------- модальное окно ---------- */
  /** Tab ходит по кругу внутри открытого окна и не уводит на страницу под ним. */
  function trapTab(e, box) {
    const list = [...box.querySelectorAll("button, a[href], input, select, textarea, [tabindex='0']")].filter(x => !x.disabled && x.offsetParent);
    const first = list[0], last = list[list.length - 1], on = document.activeElement;
    if (!first) return;
    if (!box.contains(on)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && on === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && on === last) { e.preventDefault(); first.focus(); }
  }
  let back, releaseModal = null, opener = null;       // opener: что было в фокусе до открытия окна
  function ensureModal() {
    if (back) return back;
    back = document.createElement("div");
    back.className = "modal-back";
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true"></div>`;
    document.body.appendChild(back);
    // на телефоне название переезжает в полосу с крестиком, когда заголовок ушёл за край
    back.addEventListener("scroll", () => {
      const bar = back.querySelector(".modal-bar"), h = back.querySelector(".modal h2");
      if (bar && h) bar.classList.toggle("on", h.getBoundingClientRect().bottom < bar.getBoundingClientRect().bottom - 8);
    }, { passive: true });
    // текст выделяют мышью и отпускают кнопку уже за краем окна: браузер шлёт click на фон, но закрывать окно нельзя
    let downOnBack = false;
    back.addEventListener("mousedown", e => { downOnBack = e.target === back; });
    back.addEventListener("click", e => { if (e.target === back && downOnBack) closeModal(); });
    document.addEventListener("keydown", e => {
      if (!back.classList.contains("open")) return;
      if (e.key === "Escape") return closeModal();
      if (e.key === "Tab" && !popFor) trapTab(e, back);
    });
    back.addEventListener("click", e => {
      const t = e.target.closest("[data-tag]");
      if (t) {
        e.preventDefault();
        closeModal(!window.BAR.onTagClick);
        if (window.BAR.onTagClick) window.BAR.onTagClick(t.dataset.tag);
        else location.href = "index.html#tags=" + encodeURIComponent(t.dataset.tag);
      }
      if (e.target.closest(".modal-close")) closeModal();
    });
    return back;
  }
  /** Полоса с крестиком: остаётся на виду, пока окно листают. На компьютере от неё виден только крестик. */
  const modalBar = name => `<div class="modal-bar"><b aria-hidden="true">${esc(name)}</b><button type="button" class="modal-close" aria-label="${t("modal.close")}">×</button></div>`;
  function tagChip(group, value, extraCls = "") {
    return `<button class="tag sm ${tagClass(group, value)} ${extraCls}" data-tag="${esc(group + ":" + value)}">${esc(tagText(group, value))}</button>`;
  }
  /** Окно напитка из дневника: справка вместо рецепта. */
  function drinkHTML(c) {
    const rows = [["dr.kind", c.kind], ["group.strength", c.abv], ["info.made", field(c, "made")], ["info.taste", field(c, "description")]].filter(([, v]) => v);
    return `
      ${modalBar(title(c))}
      <div class="modal-head">
        <h2>${esc(title(c))}</h2>
        ${subtitle(c) && subtitle(c) !== title(c) ? `<div class="en">${esc(subtitle(c))}</div>` : ""}
      </div>
      <div class="modal-row drink">
        ${thumbHTML(c, { badge: true })}
        <div class="modal-recipe">
          <h3>${t("modal.about")}</h3>
          <dl class="ii-rows">${rows.map(([k, v]) => `<div><dt>${esc(t(k))}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
          ${c.canon ? `<div class="ii-links">
            <a href="builder.html#ing=${encodeURIComponent(c.canon)}">${t("info.pairs")}</a>
            ${(DATA.substitutions || {})[c.canon] ? `<a href="substitutes.html#ing=${encodeURIComponent(c.canon)}">${t("info.swap")}</a>` : ""}</div>` : ""}
        </div>
      </div>`;
  }
  /** Состав и приготовление. Отдельно от окна, т.к при листании версий (recipes.js) меняется только эта часть. */
  function recipeHTML(c) {
    const own = c.version;
    return `
      ${window.SHELF.recipe(c)}
      ${c.removedText ? `<p class="mark">${esc(c.removedText)}</p>` : ""}
      <h3>${t("modal.method")}</h3>
      <p class="prose">${esc(field(c, "instructions"))}</p>
      ${own && own.note ? `<h3>${t("rc.note")}</h3><p class="prose">${esc(own.note)}</p>` : ""}`;
  }
  function cocktailHTML(c) {
    const own = c.version;                      // своя версия рецепта (recipes.js)
    const facts = [
      ["glass", term(c.glass)], ["method", term(c.method)], ["ice", term(c.ice)], ["garnish", field(c, "garnish")],
      ...(own ? [] : [["family", term(c.family)], ["era", term(c.era)], ["year", c.year], ["origin", field(c, "origin")],
      ["creator", field(c, "creator")], ["iba", c.iba && c.iba !== "—" ? term(c.iba).replace(/^IBA:\s*/, "") : ""]]),
    ].filter(([, v]) => v).map(([k, v]) => [t("fact." + k), v]);
    const tags = own ? `<span class="tag sm static g-extra">${esc(c.tag)}</span>${tagChip("strength", c.strength)}` : [
      ...c.flavor.map(t => tagChip("flavor", t)),
      tagChip("strength", c.strength),
      ...c.occasion.map(t => tagChip("occasion", t)),
      ...(c.strength === "безалкогольный" ? [] : [tagChip("base", c.base_spirit)]),
      ...c.extra.filter(t => !(c.strength === "безалкогольный" && t === "безалкогольный")).map(t => tagChip("extra", t)),
    ].join("");
    return `
      ${modalBar(own ? c.baseTitle : title(c))}
      <div class="modal-head">
        ${own ? `<button type="button" class="clear-btn rc-back" data-rc="open" data-id="${esc(own.c)}">← ${esc(t("rc.base"))}</button>` : ""}
        <h2>${esc(own ? c.baseTitle : title(c))}</h2>
        ${own ? `<div class="en">${esc(own.name)}</div>` : subtitle(c) ? `<div class="en">${esc(subtitle(c))}</div>` : ""}
        <div class="modal-tags">${tags}</div>
      </div>
      <div class="modal-row">
        ${thumbHTML(c, { badge: true })}
        <div class="modal-recipe">${recipeHTML(c)}</div>
      </div>
      <h3>${t("modal.facts")}</h3>
      <dl class="facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      ${c.description ? `<h3>${t("modal.history")}</h3><p class="prose">${esc(field(c, "description"))}</p>` : ""}
      ${(c.variations || []).length ? `<h3>${t("modal.variations")}</h3><div class="variations">${c.variations.map(v => `
        <div class="variation">
          <div class="v-head"><b>${esc(title(v))}</b>${subtitle(v) ? `<span class="en">${esc(subtitle(v))}</span>` : ""}
            ${v.strength ? `<span class="tag sm static ${tagClass("strength", v.strength)}">${esc(tagText("strength", v.strength))}</span>` : ""}</div>
          <p class="prose">${esc(field(v, "difference"))}</p>
          <div class="v-recipe">${esc(field(v, "ingredients"))}</div>
        </div>`).join("")}</div>` : ""}`;
  }
  /** На телефоне оставляем две строки тегов и кнопку «ещё», чтобы состав был ближе к началу окна. */
  function foldTags(box) {
    const chips = box ? [...box.children] : [];
    const rows = () => new Set([...box.children].filter(x => !x.hidden).map(x => x.offsetTop)).size;
    if (!MOBILE.matches || !chips.length || rows() <= 2) return;
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "more-btn";
    box.append(btn);
    let n = 0;
    do { chips[chips.length - ++n].hidden = true; btn.textContent = t("modal.tags.more", { n }); } while (rows() > 2 && n < chips.length);
    btn.onclick = () => { chips.forEach(x => { x.hidden = false; }); btn.remove(); chips[chips.length - n].focus({ preventScroll: true }); };
  }
  function openCocktail(id) {
    const c = byId[id];
    if (!c) return;
    const b = ensureModal();
    if (!b.classList.contains("open")) opener = document.activeElement;
    window.SHELF.reset();
    b.querySelector(".modal").innerHTML = c.drink ? drinkHTML(c) : cocktailHTML(c);
    b.querySelector(".modal").setAttribute("aria-label", c.version ? `${c.baseTitle}: ${c.version.name}` : title(c));
    if (!releaseModal) releaseModal = onBack(() => { releaseModal = null; closeIngInfo(); closeModal(); }, true);
    // account.js добавляет кнопки «в избранное / в список» и запоминает просмотр
    document.dispatchEvent(new CustomEvent("bar:cocktail", { detail: { id, modal: b.querySelector(".modal") } }));
    b.classList.add("open");
    document.body.style.overflow = "hidden";
    b.scrollTop = 0;
    foldTags(b.querySelector(".modal-tags"));
    b.querySelector(".modal-close").focus({ preventScroll: true });
    if (window.BAR.onModal) window.BAR.onModal(id);
  }
  function closeModal(leave) {
    if (!back) return;
    if (back.contains(document.activeElement) && opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
    back.classList.remove("open");
    document.body.style.overflow = "";
    if (window.BAR.onModal) window.BAR.onModal(null);
    if (releaseModal) { const r = releaseModal; releaseModal = null; r(leave === true); }
  }

  /** Плавность прокрутки с учётом настройки «уменьшить движение». */
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

  /* ---------- хэш-параметры URL ---------- */
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    return Object.fromEntries(p.entries());
  }
  function writeHash(obj) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(obj)) if (v) p.set(k, v);
    const s = p.toString();
    history.replaceState(history.state, "", s ? "#" + s : location.pathname + location.search);
    curUrl = location.href;
  }

  /** Для поиска: без регистра, «ё» как «е», «curaçao» как «curacao», любой апостроф как прямой. Кириллицу не разбираем, иначе «й» станет «и». */
  const norm = s => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[’‘ʼ`]/g, "'")
    .replace(/[\u00c0-\u024f]/g, ch => ch.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));

  /** Для сравнения названий: norm без знаков и связок. «Gin & Tonic», «gin and tonic» и «gin-tonic» совпадают. */
  const plain = s => (" " + norm(s).replace(/'/g, "").replace(/[^\p{L}\p{N}%]+/gu, " ") + " ")
    .replace(/ (?:and|n|и) (?=\S)/g, " ").replace(/whisky/g, "whiskey").trim();
  /** Под какими названиями ищут ингредиент: на обоих языках, как в рецептах («просекко») и народные из данных. */
  const ingHay = plainMap();
  for (const [n, v] of Object.entries(DATA.ingredients)) ingHay[n] = [n, ...Object.values(v.i18n || {}), ...(v.aliases || [])];
  for (const c of DATA.cocktails) for (const i of c.ingredients) if (i.canon.length === 1)
    ingHay[i.canon[0]].push(...[i.name, ...Object.values(i.i18n || {})].map(s => s.replace(/\(.*?\)/g, "").split(/ (?:или|or) /)[0]));
  for (const n in ingHay) ingHay[n] = plain([...new Set(ingHay[n])].join(" | "));
  const ingFind = (n, q) => {
    const own = plain(n + " " + ingName(n)), all = " " + ingHay[n];
    return plain(q).split(" ").every(w => own.includes(w) || all.includes(" " + w));
  };

  /** Запоминает кнопку в фокусе по её data-атрибутам. Возвращает функцию, которая после перерисовки box вернёт фокус на такую же. */
  function keepFocus(box) {
    const a = document.activeElement;
    if (!a || !box || !box.contains(a) || a.id) return () => {};
    const sel = a.tagName.toLowerCase() + [...a.attributes].filter(x => x.name.startsWith("data-")).map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join("");
    return () => {
      if (a.isConnected || !sel.includes("[")) return;
      const b = box.querySelector(sel);
      if (b) b.focus({ preventScroll: true });
    };
  }

  /* ---------- телефон: иконки нижнего меню ---------- */
  const NAV_ICONS = {
    "index.html": `<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>`,
    "mybar.html": `<path d="M10 2.5h4M10.5 2.5v4.2L8.5 10v10.2c0 .7.6 1.3 1.3 1.3h4.4c.7 0 1.3-.6 1.3-1.3V10l-2-3.3V2.5"/><path d="M8.5 13.5h7v4.5h-7z"/>`,
    "diary.html": `<rect x="4" y="5" width="16" height="15.5" rx="2.5"/><path d="M4 10h16M8.5 2.8V7M15.5 2.8V7M8.5 15l2.4 2.4 4.6-4.6"/>`,
    "builder.html": `<circle cx="12" cy="12" r="3"/><circle cx="4.5" cy="5.5" r="2"/><circle cx="19.5" cy="5.5" r="2"/><circle cx="5.5" cy="19" r="2"/><circle cx="18.5" cy="18.5" r="2"/><path d="m6 7 3.8 3M18 7l-3.8 3M7 17.6l2.8-3.3M17 17l-2.9-2.9"/>`,
    "cabinet.html": `<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4"/>`,
    "settings.html": `<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>`,
    more: `<circle cx="5.5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18.5" cy="12" r="1.4"/>`,
    "substitutes.html": `<path d="M4 8h15m-3.5-3.5L19 8l-3.5 3.5M20 16H5m3.5-3.5L5 16l3.5 3.5"/>`,
  };
  const navIcon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_ICONS[k]}</svg>`;
  document.querySelectorAll(".nav a, .nav button").forEach(a => {
    const icon = a.getAttribute("href") || "more";
    if (!NAV_ICONS[icon] || a.querySelector("svg")) return;
    const label = a.textContent;
    a.innerHTML = `${navIcon(icon)}<span data-i18n="${esc(a.dataset.i18n)}">${esc(label)}</span>`;
    if (a.classList.contains("active")) a.setAttribute("aria-current", "page");
    a.removeAttribute("data-i18n");              // иначе повторный перевод страницы (I18N.add) сотрёт иконку
  });

  /* ---------- подсказка к странице: «?» рядом с заголовком ----------
     Мышью открывается по наведению, нажатие закрепляет её до следующего нажатия, клика мимо или Escape.
     На сенсорном экране и с клавиатуры работает только нажатие. */
  (function pageHelp() {
    const btn = document.querySelector(".help-btn"), box = document.getElementById("pageHelp");
    if (!btn || !box) return;
    let pinned = false, timer = 0;
    const show = on => {
      clearTimeout(timer);
      if (!on) pinned = false;
      box.hidden = !on;
      btn.setAttribute("aria-expanded", on);
    };
    btn.addEventListener("click", () => {
      const on = !pinned;
      show(on);
      pinned = on;
    });
    for (const el of [btn, box]) {
      el.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") show(true); });
      el.addEventListener("pointerleave", e => {      // пауза, чтобы успеть перевести курсор с кнопки на текст
        if (e.pointerType === "mouse" && !pinned) timer = setTimeout(show, 200, false);
      });
    }
    document.addEventListener("click", e => { if (!btn.contains(e.target) && !box.contains(e.target)) show(false); });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || box.hidden) return;
      if (box.contains(document.activeElement)) btn.focus();
      show(false);
    });
  })();

  /* ---------- телефон: шторка снизу ----------
     sheet(panel, {anchor, title}) — на узком экране panel уезжает в выезжающую снизу шторку,
     перед anchor появляется кнопка-открывашка. На компьютере ничего не меняется
     (обёртка display: contents, кнопка и шапка скрыты стилями). */
  let sheetBack;
  function sheet(panel, opts = {}) {
    const wrap = document.createElement("div");
    wrap.className = "sheet-wrap " + (opts.cls || "");
    const head = document.createElement("div");
    head.className = "sheet-head";
    head.innerHTML = `<span class="sheet-grip"></span><b>${esc(opts.title || "")}</b>
      <button class="sheet-done" type="button">${esc(t("sheet.done"))}</button>`;
    panel.parentNode.insertBefore(wrap, panel);
    wrap.append(head, panel);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sheet-open";
    const anchor = opts.anchor || wrap;
    anchor.parentNode.insertBefore(btn, anchor);

    if (!sheetBack) {
      sheetBack = document.createElement("div");
      sheetBack.className = "sheet-back";
      document.body.appendChild(sheetBack);
    }
    let isOpen = false, release = null;
    const api = {
      open() {
        if (!MOBILE.matches || isOpen) return;
        isOpen = true;
        release = onBack(() => { release = null; api.close(); });
        wrap.classList.add("open"); sheetBack.classList.add("open");
        document.body.classList.add("sheet-lock");
        sheetBack.onclick = api.close;
        wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-label", opts.title || ""); wrap.setAttribute("aria-modal", "true");
        head.querySelector(".sheet-done").focus({ preventScroll: true });
      },
      close() {
        if (!isOpen) return;
        isOpen = false;
        wrap.classList.remove("open"); sheetBack.classList.remove("open");
        document.body.classList.remove("sheet-lock");
        wrap.removeAttribute("role"); wrap.removeAttribute("aria-label"); wrap.removeAttribute("aria-modal");
        if (wrap.contains(document.activeElement)) btn.focus({ preventScroll: true });
        if (release) { const r = release; release = null; r(); }
      },
      /** закрыть, если открыта на телефоне (после выбора в списке с одним вариантом) */
      closeOnMobile() { if (MOBILE.matches) api.close(); },
      setLabel(html) { btn.innerHTML = html; },
      setDone(text) { head.querySelector(".sheet-done").textContent = text; },
      get mobile() { return MOBILE.matches; },
    };
    btn.addEventListener("click", api.open);
    head.querySelector(".sheet-done").addEventListener("click", api.close);
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") api.close();
      if (e.key === "Tab" && isOpen && !popFor) trapTab(e, wrap);
    });
    MOBILE.addEventListener?.("change", () => { if (!MOBILE.matches) api.close(); });
    return api;
  }

  /* ---------- карточка ингредиента (всплывающая плашка / шторка на телефоне) ----------
     Любой элемент с data-ing-info="Канон. имя" открывает её по клику — перехват в фазе capture,
     поэтому работает и внутри кнопок-карточек, и поверх модалки коктейля. */
  const usageCount = new Map();
  for (const c of DATA.cocktails) for (const n of new Set(c.ingredients.flatMap(i => i.canon)))
    usageCount.set(n, (usageCount.get(n) || 0) + 1);
  function abvClass(abv) {
    const v = parseFloat(String(abv || "").replace(",", "."));
    if (!v) return "st-zero";
    return v < 15 ? "st-light" : v < 30 ? "st-medium" : "st-strong";
  }
  function ingInfoHTML(n, opts = {}) {
    const ing = DATA.ingredients[n] || {};
    const info = ing.info;
    const cat = ing.category || "";
    const k = usageCount.get(n) || 0;
    const rows = info ? `
      <dl class="ii-rows">
        <div><dt>${t("info.made")}</dt><dd>${esc(field(info, "made_from"))}</dd></div>
        <div><dt>${t("info.taste")}</dt><dd>${esc(field(info, "taste"))}</dd></div>
      </dl>` : "";
    const links = opts.links === false ? "" : `<div class="ii-links">
        <a href="builder.html#ing=${encodeURIComponent(n)}">${t("info.pairs")}</a>
        ${(DATA.substitutions || {})[n] ? `<a href="substitutes.html#ing=${encodeURIComponent(n)}">${t("info.swap")}</a>` : ""}
        ${window.SHELF.BASICS.has(n) ? "" : window.SHELF.buyBtn([n])}
      </div>`;
    return `
      <div class="ii-head">
        <span class="cat-dot" style="background:${catColor(cat)}"></span>
        <b>${esc(ingName(n))}</b>
        ${info ? `<span class="ii-abv ${abvClass(info.abv)}">${esc(abvText(info.abv))}</span>` : ""}
      </div>
      <div class="ii-meta">${esc(term(cat))}${k ? `, ${esc(inCocktails(k))}` : ""}</div>
      ${rows}${links}`;
  }
  /** «в 5 коктейлях» */
  const inCocktails = n => t("subs.in", { n, word: I.plural(n, ["коктейле", "коктейлях", "коктейлях"], ["cocktail", "cocktails"]) });
  /** короткая строка для встраивания: «40%, из чего…, вкус…» */
  function infoBtn(n) {
    return `<span class="info-btn" data-ing-info="${esc(n)}" role="button" tabindex="0"
      aria-label="${esc(t("info.aria", { name: ingName(n) }))}" title="${esc(t("info.aria", { name: ingName(n) }))}">i</span>`;
  }
  let pop, popBack, popFor = null, popAnchor = null, releasePop = null;
  function closeIngInfo(leave) {
    if (!pop || !popFor) return;
    pop.classList.remove("open"); popBack.classList.remove("open");
    popFor = null;
    if (popAnchor && popAnchor.focus) popAnchor.focus({ preventScroll: true });
    popAnchor = null;
    if (releasePop) { const r = releasePop; releasePop = null; r(leave === true); }
  }
  function openIngInfo(n, anchor) {
    if (!DATA.ingredients[n]) return;
    if (!pop) {
      pop = document.createElement("div");
      pop.className = "ing-pop"; pop.setAttribute("role", "dialog");
      popBack = document.createElement("div");
      popBack.className = "ing-pop-back";
      document.body.append(popBack, pop);
    }
    popFor = n; popAnchor = anchor;
    if (!releasePop) releasePop = onBack(() => { releasePop = null; closeIngInfo(); });
    pop.innerHTML = `<button class="ii-close" type="button" aria-label="${t("modal.close")}">×</button>${ingInfoHTML(n)}`;
    pop.setAttribute("aria-label", ingName(n));
    const mobile = MOBILE.matches;
    pop.classList.toggle("as-sheet", mobile);
    if (mobile) pop.setAttribute("aria-modal", "true"); else pop.removeAttribute("aria-modal");
    popBack.classList.toggle("open", mobile);
    pop.style.left = pop.style.top = "";
    pop.classList.add("open");
    if (!mobile && anchor) {
      const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, m = 10;
      const left = Math.min(Math.max(m, r.left), innerWidth - w - m);
      const below = r.bottom + 8 + h < innerHeight - m;
      pop.style.left = left + "px";
      pop.style.top = (below ? r.bottom + 8 : Math.max(m, r.top - 8 - h)) + "px";
    }
    pop.querySelector(".ii-close").focus({ preventScroll: true });
  }
  document.addEventListener("click", e => {
    const trg = e.target.closest && e.target.closest("[data-ing-info]");
    if (trg) {
      e.preventDefault(); e.stopPropagation();
      const n = trg.dataset.ingInfo;
      return popFor === n ? closeIngInfo() : openIngInfo(n, trg);
    }
    if (!popFor) return;
    if (pop.contains(e.target)) {
      if (e.target.closest(".ii-close")) { e.preventDefault(); e.stopPropagation(); closeIngInfo(); }
      // ссылка внутри работает как обычно, но если она ведёт на эту же страницу, окна поверх неё нужно убрать
      const a = e.target.closest("a[href]");
      if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        closeIngInfo(true);
        if (a.pathname === location.pathname) closeModal(true);
      }
      return;
    }
    e.preventDefault(); e.stopPropagation();   // клик мимо — только закрыть плашку
    closeIngInfo();
  }, true);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && popFor) { e.stopImmediatePropagation(); closeIngInfo(); return; }
    if (e.key === "Tab" && popFor) return trapTab(e, pop);
    const trg = (e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest("[data-ing-info]");
    if (trg && trg.tagName !== "BUTTON") { e.preventDefault(); e.stopPropagation(); openIngInfo(trg.dataset.ingInfo, trg); }
  }, true);
  window.addEventListener("scroll", () => { if (popFor && !MOBILE.matches) closeIngInfo(); }, true);
  window.addEventListener("resize", () => closeIngInfo());

  window.BAR = {
    DATA, byId, esc, cut, norm, plain, ingFind, abvText, keepFocus, GROUPS, STRENGTH_ORDER, tagClass, tagText,
    t, L, term, ingName, rawName, field, title, subtitle, cmp, plural: I.plural,
    catColor, ingCategory, thumbHTML, recipeHTML, modalBar, glassSVG, strengthBadge,
    fmtAmount, navIcon, onBack, smooth, openCocktail, closeModal, tagChip, readHash, writeHash, sheet,
    usage: n => usageCount.get(n) || 0, ingInfoHTML, inCocktails, infoBtn, openIngInfo, closeIngInfo, abvClass,
    onTagClick: null, onModal: null,
  };
})();
