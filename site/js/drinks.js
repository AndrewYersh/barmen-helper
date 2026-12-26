/* Напитки для дневника: пиво, вино, креплёное, сидр, ликёры и крепкое.
   Каждый напиток заводим объектом той же формы, что и коктейль, и кладём в общий byId,
   поэтому дневник, оценки и заметки работают с ним так же, как с коктейлем (отличие в поле drink).
   id попадает в дневник пользователя, поэтому после публикации его не меняем.
   Подключается после common.js и до account.js. */
(function () {
  const I = window.I18N;
  const { DATA, byId, L } = window.BAR;

  I.add({
    ru: {
      "dr.beer": "Пиво", "dr.wine": "Вино", "dr.fort": "Креплёное", "dr.cider": "Сидр и другое",
      "dr.liqueur": "Ликёры", "dr.strong": "Крепкое",
    },
    en: {
      "dr.beer": "Beer", "dr.wine": "Wine", "dr.fort": "Fortified", "dr.cider": "Cider & more",
      "dr.liqueur": "Liqueurs", "dr.strong": "Spirits",
    },
  });

  // бокал и цвет по умолчанию; без цвета его подбирает common.js по названию
  const GROUPS = {
    beer: { glass: "пивной бокал", color: "#e3a93c", fizz: true },
    wine: { glass: "винный бокал", color: "#8e1f36" },
    fort: { glass: "винный бокал", color: "#a5502f" },
    cider: { glass: "хайбол", color: "#e6c262", fizz: true },
    liqueur: { glass: "шот" },
    strong: { glass: "рокс" },
  };

  /* Напитки, которых нет среди ингредиентов: [id, название, короткое название для кнопки, крепость, вкус, оформление].
     Тексты даём парами [русский, английский]. */
  const OWN = {
    beer: [
      ["light", ["Светлое пиво", "Pale lager"], ["Светлое", "Pale lager"], "4–5,5%", ["Зерно, мягкая хмелевая горечь, лёгкое тело", "Grain, soft hop bitterness, light body"]],
      ["dark", ["Тёмное пиво", "Dark beer"], ["Тёмное", "Dark"], "4,5–6%", ["Жжёный солод, карамель, хлебная корка", "Roasted malt, caramel, bread crust"], { color: "#5a2a14" }],
      ["craft", ["Крафтовое пиво", "Craft beer"], ["Крафтовое", "Craft"], "4–10%", ["Зависит от пивоварни: от фруктового до смолистого", "Depends on the brewery, from fruity to resinous"], { color: "#cf7a2c" }],
      ["wheat", ["Пшеничное пиво", "Wheat beer"], ["Пшеничное", "Wheat"], "4,5–5,5%", ["Банан, гвоздика, мягкая кислинка", "Banana, clove, gentle tartness"], { color: "#efc765" }],
      ["ipa", ["IPA и эль", "IPA & ale"], null, "4,5–7,5%", ["Цитрус, хвоя, выраженная хмелевая горечь", "Citrus, pine, pronounced hop bitterness"], { color: "#d98a35" }],
      ["stout", ["Стаут и портер", "Stout & porter"], null, "4–8%", ["Кофе, тёмный шоколад, жжёный ячмень", "Coffee, dark chocolate, roasted barley"], { color: "#2e1810" }],
      ["sour", ["Кислое пиво", "Sour beer"], ["Кислое", "Sour"], "3–7%", ["Кисломолочная или винная кислотность, ягоды", "Lactic or vinous acidity, berries"], { color: "#e59a6a" }],
      ["fruit", ["Фруктовое пиво", "Fruit beer"], ["Фруктовое", "Fruit"], "2,5–5%", ["Вишня, малина, персик, заметная сладость", "Cherry, raspberry, peach, noticeable sweetness"], { color: "#c2405a" }],
      ["zero", ["Безалкогольное пиво", "Non-alcoholic beer"], ["Безалкогольное", "Alcohol-free"], "0–0,5%", ["Зерно, солод, лёгкая горечь", "Grain, malt, light bitterness"], { color: "#ecc25a", zero: true }],
    ],
    wine: [
      ["rose", ["Розовое вино", "Rosé wine"], ["Розовое", "Rosé"], "11–13%", ["Клубника, цитрус, свежая кислотность", "Strawberry, citrus, fresh acidity"], { color: "#e99a94" }],
      ["orange", ["Оранжевое вино", "Orange wine"], ["Оранжевое", "Orange"], "11–14%", ["Курага, орех, чайная терпкость", "Dried apricot, nuts, tea-like tannins"], { color: "#e08a3a" }],
      ["zero", ["Безалкогольное вино", "Non-alcoholic wine"], ["Безалкогольное", "Alcohol-free"], "0–0,5%", ["Виноград, лёгкая кислотность", "Grape, light acidity"], { color: "#b04a5c", zero: true }],
    ],
    fort: [
      ["madeira", ["Мадера", "Madeira"], null, "17–22%", ["Карамель, орех, яркая кислотность", "Caramel, nuts, bright acidity"], { color: "#b5652a" }],
      ["marsala", ["Марсала", "Marsala"], null, "15–20%", ["Изюм, жжёный сахар, ваниль", "Raisin, burnt sugar, vanilla"], { color: "#a4551f" }],
    ],
    cider: [
      ["perry", ["Перри", "Perry"], null, "4–8%", ["Груша, белые цветы, мягкая сладость", "Pear, white flowers, soft sweetness"], { color: "#ecd98e" }],
      ["mead", ["Медовуха", "Mead"], null, "5–12%", ["Мёд, пряности, травы", "Honey, spices, herbs"], { color: "#e0a030" }],
      ["seltzer", ["Алкогольная газировка", "Hard seltzer"], null, "4–6%", ["Содовая с фруктовым ароматом, почти без сахара", "Soda with fruit aroma, almost no sugar"], { color: "#dfe6e0" }],
    ],
    liqueur: [
      ["tincture", ["Настойка", "Infused spirit"], null, "20–45%", ["Ягоды, травы, корни или специи на спиртовой основе", "Berries, herbs, roots or spices in a spirit base"], { color: "#b3344c" }],
      ["nalivka", ["Наливка", "Nalivka (fruit cordial)"], null, "15–25%", ["Сладкая, вкус вишни, сливы или смородины", "Sweet, with cherry, plum or currant"], { color: "#8e1f3c" }],
    ],
    strong: [
      ["samogon", ["Самогон", "Samogon (moonshine)"], null, "40–50%", ["Зерно, хлеб или фрукты, зависит от сырья", "Grain, bread or fruit, depending on the base"], { color: "#efe9dc" }],
      ["chacha", ["Чача", "Chacha"], null, "40–60%", ["Виноградная косточка, изюм", "Grape seed, raisin"], { color: "#efe9dc" }],
    ],
  };

  /* Напитки, которые уже есть среди ингредиентов: id → базовое имя. Перевод, крепость и вкус берём из data.js. */
  const FROM_DATA = {
    wine: { white: "Белое вино", red: "Красное вино", sparkling: "Игристое вино", champagne: "Шампанское" },
    fort: {
      port: "Портвейн", sherry: "Херес", vermouth_red: "Красный вермут", vermouth_white: "Белый вермут", vermouth_dry: "Сухой вермут",
      lillet: "Лилле Блан", dubonnet: "Дюбонне", ginger_wine: "Имбирное вино",
    },
    cider: { cider: "Сидр", sake: "Сакэ" },
    liqueur: {
      amaretto: "Амаретто", orange_curacao: "Апельсиновый кюрасао", cacao: "Ликёр какао", mint: "Мятный ликёр", benedictine: "Бенедиктин",
      blue_curacao: "Блю кюрасао", drambuie: "Драмбуи", berry: "Ягодный ликёр", chartreuse: "Шартрез", coffee: "Кофейный ликёр",
      triple_sec: "Трипл-сек", cassis: "Ликёр кассис", passion_fruit: "Ликёр маракуйи", maraschino: "Мараскино", peach: "Персиковый ликёр",
      cream: "Сливочный ликёр", falernum: "Фалернум", violette: "Фиалковый ликёр", cherry: "Вишнёвый ликёр", jagermeister: "Ягермайстер",
      licor43: "Ликёр 43", apricot: "Абрикосовый ликёр", banana: "Банановый ликёр", galliano: "Гальяно", melon: "Дынный ликёр",
      coconut_rum: "Кокосовый ром", allspice: "Ликёр душистого перца", limoncello: "Лимончелло", almond: "Миндальный ликёр", sambuca: "Самбука",
      sloe_gin: "Тёрновый джин", apple: "Яблочный ликёр", egg: "Яичный ликёр", southern_comfort: "Southern Comfort", anise: "Анисовый ликёр",
      watermelon: "Арбузный ликёр", butterscotch: "Ирисковый шнапс", cinnamon: "Коричный ликёр", elderflower: "Ликёр бузины", lychee: "Ликёр личи",
      honey: "Медовый ликёр", hazelnut: "Ореховый ликёр", pastis: "Пастис", swedish_punsch: "Шведский пунш",
      amaro: "Амаро", aperol: "Апероль", campari: "Кампари", fernet: "Фернет-Бранка", pimms: "Пиммс", suze: "Сюз",
    },
    strong: {
      vodka: "Водка", gin: "Джин", scotch: "Скотч", peated_scotch: "Торфяной скотч", irish_whiskey: "Ирландский виски", bourbon: "Бурбон",
      rye: "Ржаной виски", japanese_whisky: "Японский виски", canadian_whisky: "Канадский виски", cognac: "Коньяк / бренди",
      white_rum: "Белый ром", gold_rum: "Золотой ром", dark_rum: "Тёмный ром", spiced_rum: "Пряный ром", rhum_agricole: "Агриколь-ром",
      cachaca: "Кашаса", tequila: "Текила", mezcal: "Мескаль", calvados: "Кальвадос", pisco: "Писко", grappa: "Граппа", kirsch: "Кирш",
      absinthe: "Абсент", aquavit: "Аквавит", aguardiente: "Агуардиенте", soju: "Соджу",
    },
  };
  const LOOK = {
    "wine-white": { color: "#ead98a", short: ["Белое", "White"] }, "wine-red": { short: ["Красное", "Red"] },
    "wine-sparkling": { color: "#ecd98e", glass: "флюте", fizz: true, short: ["Игристое", "Sparkling"] },
    "wine-champagne": { color: "#f0dc9a", glass: "флюте", fizz: true },
    "fort-port": { color: "#7a1a2e" }, "fort-vermouth_white": { color: "#e8d9a0" }, "fort-vermouth_dry": { color: "#ece2b8" },
    "fort-lillet": { color: "#ecd08a" }, "fort-ginger_wine": { color: "#dba24a" },
    "cider-sake": { color: "#efe9dc", glass: "шот", fizz: false },
    "liqueur-campari": { color: "#c8321f" }, "liqueur-aperol": { color: "#e8602c" }, "liqueur-suze": { color: "#ecd04a" },
    "liqueur-triple_sec": { color: "#efe9dc" }, "liqueur-maraschino": { color: "#efe9dc" }, "liqueur-lychee": { color: "#f3dcd8" },
    "liqueur-violette": { color: "#8a6bc0" }, "liqueur-coconut_rum": { color: "#efe9dc" }, "liqueur-watermelon": { color: "#e5566e" },
    "liqueur-elderflower": { color: "#ede3a8" }, "liqueur-limoncello": { color: "#f0d34a" }, "liqueur-sloe_gin": { color: "#9a1f3a" },
    "liqueur-amaro": { color: "#5a2a18" }, "liqueur-fernet": { color: "#3a2214" }, "liqueur-anise": { color: "#efe9dc" },
    "liqueur-egg": { color: "#f0cf5c" }, "liqueur-pastis": { color: "#e6e0a0" },
    "strong-white_rum": { color: "#efe9dc" }, "strong-cachaca": { color: "#efe9dc" }, "strong-mezcal": { color: "#f0e6c8" },
    "strong-pisco": { color: "#efe9dc" }, "strong-kirsch": { color: "#efe9dc" }, "strong-aquavit": { color: "#f0e2b0" },
    "strong-aguardiente": { color: "#efe9dc" }, "strong-soju": { color: "#efe9dc" }, "strong-dark_rum": { color: "#7a3a18" },
  };

  // границы те же, что у подписи крепости в справке об ингредиенте
  function strength(abv, zero) {
    const v = parseFloat(String(abv).replace(",", "."));
    return zero || !v ? "безалкогольный" : v < 15 ? "лёгкий" : v < 30 ? "средний" : "крепкий";
  }
  function make(group, key, d) {
    const id = `drink-${group}-${key}`, look = { ...GROUPS[group], ...LOOK[`${group}-${key}`], ...d.look };
    return {
      id, drink: true, group, kind: I.t("dr." + group), canon: d.canon || "",
      name_ru: d.name[0], name_en: d.name[1], short: (d.short || look.short || d.name)[L === "ru" ? 0 : 1],
      abv: L === "ru" ? d.abv : d.abv.replace(/,/g, "."), strength: strength(d.abv, look.zero), glass: look.glass, color: look.color,
      description: d.taste[0], made: d.made ? d.made[0] : "", i18n: { en: { description: d.taste[1], made: d.made ? d.made[1] : "" } },
      flavor: look.fizz ? ["игристый"] : [], occasion: [], extra: [], base_spirit: "",
      ingredients: [{ name: d.name[0], canon: d.canon ? [d.canon] : [], amount: "", unit: "" }],
    };
  }

  const all = [];
  for (const group of Object.keys(GROUPS)) {
    const list = [];
    for (const [key, canon] of Object.entries(FROM_DATA[group] || {})) {
      const g = DATA.ingredients[canon];
      if (!g) { console.warn("drinks.js: нет ингредиента", canon); continue; }
      const info = g.info || {}, en = (info.i18n || {}).en || {};
      list.push(make(group, key, { name: [canon, (g.i18n || {}).en || canon], abv: info.abv || "", canon,
        taste: [info.taste || "", en.taste || ""], made: [info.made_from || "", en.made_from || ""] }));
    }
    for (const [key, name, short, abv, taste, look] of OWN[group] || []) list.push(make(group, key, { name, short, abv, taste, look }));
    if (group === "wine") {                       // сначала три основных цвета
      const order = ["white", "red", "rose"];
      const at = d => (order.indexOf(d.id.slice(11)) + 1) || 9;
      list.sort((a, b) => at(a) - at(b));
    }
    all.push(...list);
  }
  all.forEach(d => { byId[d.id] = d; });

  window.DRINKS = { all, groups: Object.keys(GROUPS), of: g => all.filter(d => d.group === g), is: id => String(id).startsWith("drink-") };
})();
