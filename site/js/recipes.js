/* Свои версии рецептов. Версия хранится в состоянии пользователя (account.js) записью
     { id: "r_…", c: id коктейля, name, s: крепость, ing: [{ n: ингредиент, a: количество, u: единица, o: по желанию }], how, note, created }.
   Пустое how означает, что готовим как в исходном рецепте. Для показа build() собирает из неё объект той же формы,
   что и коктейль, а account.js кладёт его в общий byId, поэтому версия открывается, попадает в списки и в дневник
   наравне с остальными. Подключается после common.js и до account.js, к window.ACC обращается уже по событиям. */
(function () {
  const I = window.I18N;
  const B = window.BAR;
  const { DATA, byId, esc, norm, title, field, rawName, ingName, term, tagText, fmtAmount, ingCategory, cmp, L, STRENGTH_ORDER } = B;

  I.add({
    ru: {
      "rc.new": "Своя версия", "rc.edit": "Изменить", "rc.del": "Удалить", "rc.base": "Исходный рецепт", "rc.save.copy": "Сохранить рецепт себе",
      "rc.cards": "Версии рецепта", "rc.prev": "Предыдущая версия", "rc.next": "Следующая версия", "rc.open": "Открыть",
      "rc.add.hint": "Начнём с исходного рецепта", "rc.tag": "моя версия", "rc.tag.by": "версия автора",
      "rc.def": "Моя версия", "rc.title": "Своя версия: {name}", "rc.title.edit": "Изменить версию: {name}",
      "rc.name": "Название версии", "rc.name.ph": "Например: с мескалем",
      "rc.strength": "Крепость", "rc.ing": "Состав", "rc.ing.name": "Ингредиент", "rc.ing.amt": "Количество", "rc.ing.unit": "Единица",
      "rc.ing.rm": "Убрать ингредиент: {name}", "rc.ing.add": "Добавить ингредиент", "rc.unit.none": "без единицы",
      "rc.how": "Приготовление", "rc.note": "Комментарий", "rc.note.ph": "Что получилось и почему так",
      "rc.note.hint": "Комментарий увидит и тот, с кем вы поделитесь этой версией в подборке.",
      "rc.save": "Сохранить", "rc.cancel": "Отмена", "rc.draft": "Мы вернули правки, которые вы не успели сохранить.",
      "rc.err.empty": "Добавьте хотя бы один ингредиент.",
      "rc.del.ask": "Удалить версию «{name}»? Она пропадёт из списков и подборок, а записи дневника останутся за исходным коктейлем.",
      "rc.instead": "вместо: {n}", "rc.was": "было: {n}", "rc.added": "добавлено", "rc.removed": "Убрано: {n}",
      "rc.same": "Состав как в исходном рецепте", "rc.how.new": "другое приготовление",
    },
    en: {
      "rc.new": "My version", "rc.edit": "Edit", "rc.del": "Delete", "rc.base": "Original recipe", "rc.save.copy": "Save this recipe",
      "rc.cards": "Recipe versions", "rc.prev": "Previous version", "rc.next": "Next version", "rc.open": "Open",
      "rc.add.hint": "Starts from the original recipe", "rc.tag": "my version", "rc.tag.by": "author's version",
      "rc.def": "My version", "rc.title": "My version: {name}", "rc.title.edit": "Edit version: {name}",
      "rc.name": "Version name", "rc.name.ph": "E.g. with mezcal",
      "rc.strength": "Strength", "rc.ing": "Ingredients", "rc.ing.name": "Ingredient", "rc.ing.amt": "Amount", "rc.ing.unit": "Unit",
      "rc.ing.rm": "Remove ingredient: {name}", "rc.ing.add": "Add an ingredient", "rc.unit.none": "no unit",
      "rc.how": "Method", "rc.note": "Comment", "rc.note.ph": "How it turned out and why",
      "rc.note.hint": "Anyone you share this version with in a collection will see the comment too.",
      "rc.save": "Save", "rc.cancel": "Cancel", "rc.draft": "We restored the changes you had not saved.",
      "rc.err.empty": "Add at least one ingredient.",
      "rc.del.ask": "Delete the version “{name}”? It will disappear from lists and collections, and its diary entries will move to the original cocktail.",
      "rc.instead": "instead of: {n}", "rc.was": "was: {n}", "rc.added": "added", "rc.removed": "Removed: {n}",
      "rc.same": "Same ingredients as the original", "rc.how.new": "different method",
    },
  });
  const t = I.t;
  const LEN = { name: 60, ing: 60, amount: 12, unit: 20, how: 1000, note: 500, rows: 20 };   // те же числа в server/app.py
  const ID_RE = /^r_[a-z0-9]{4,16}$/;

  /* ---------- ингредиенты: по введённому тексту на любом языке находим известный ---------- */
  const dict = new Map();
  const learn = (v, names) => names.forEach(s => { const k = norm(s).trim(); if (k && !dict.has(k)) dict.set(k, v); });
  for (const [n, g] of Object.entries(DATA.ingredients)) learn({ name: n, i18n: g.i18n, canon: [n] }, [n, ...Object.values(g.i18n || {})]);
  for (const c of DATA.cocktails) for (const i of c.ingredients)
    learn({ name: i.name, i18n: i.i18n, canon: i.canon }, [i.name, ...Object.values(i.i18n || {})]);
  const resolve = n => dict.get(norm(n).trim()) || { name: n, canon: [n] };
  const units = [...DATA.cocktails.flatMap(c => c.ingredients).reduce((m, i) => m.set(i.unit, (m.get(i.unit) || 0) + 1), new Map())]
    .filter(([u]) => u).sort((a, b) => b[1] - a[1]).map(([u]) => u);

  /* ---------- проверка чужой записи: файл или резервная копия могли быть испорчены ---------- */
  function clean(r) {
    if (!r || typeof r !== "object" || !ID_RE.test(r.id) || typeof r.c !== "string" || !Array.isArray(r.ing)) return null;
    const str = (v, n) => (typeof v === "string" ? B.cut(v, n).trim() : "");
    const ing = r.ing.slice(0, LEN.rows).filter(x => x && str(x.n, LEN.ing)).map(x =>
      ({ n: str(x.n, LEN.ing), a: str(x.a, LEN.amount), u: str(x.u, LEN.unit), ...(x.o === true && { o: true }) }));
    if (!ing.length) return null;
    return { id: r.id, c: r.c, name: str(r.name, LEN.name) || t("rc.def"), s: STRENGTH_ORDER.includes(r.s) ? r.s : "", ing,
             how: str(r.how, LEN.how), note: str(r.note, LEN.note), created: Number.isInteger(r.created) && r.created > 0 ? r.created : 0 };
  }

  /* ---------- отличия от исходного рецепта ---------- */
  /** Подписывает изменённые ингредиенты и возвращает убранные и краткий перечень отличий. */
  function compare(mine, base) {
    const left = [...base], key = i => i.canon.join("|"), bits = [];
    const take = f => { const k = left.findIndex(f); return k < 0 ? null : left.splice(k, 1)[0]; };
    const pairs = mine.map(i => [i, take(b => b.name === i.name)]);
    pairs.forEach(p => { p[1] = p[1] || take(b => key(b) === key(p[0])); });
    // оставшееся считаем заменой, если ингредиенты из одной категории (джин и мескаль)
    pairs.forEach(p => {
      if (p[1]) return;
      const cat = ingCategory(p[0].canon[0]), b = cat && take(x => ingCategory(x.canon[0]) === cat);
      if (b) { p[1] = b; p[2] = true; }
    });
    for (const [i, b, swap] of pairs) {
      const name = rawName(i), now = fmtAmount(i).trim();
      if (!b) { i.mark = t("rc.added"); bits.push("+ " + name); continue; }
      const old = fmtAmount(b).trim();
      if (swap) { i.mark = t("rc.instead", { n: rawName(b) }); bits.push(`${rawName(b)} → ${name}`); }
      else if (old !== now) { i.was = b; i.mark = t("rc.was", { n: old || "—" }); bits.push(`${name}: ${old || "—"} → ${now || "—"}`); }
    }
    left.forEach(b => bits.push("− " + rawName(b)));
    return { removed: left.map(rawName), bits };
  }

  /** Объект для показа или null, если исходного коктейля в данных нет. foreign: версия из чужой подборки. */
  function build(r, foreign) {
    const base = byId[r.c];
    if (!base || base.version || base.drink) return null;
    const ingredients = r.ing.map(x => ({ ...resolve(x.n), amount: x.a, unit: x.u, optional: !!x.o }));
    const { removed, bits } = compare(ingredients, base.ingredients);
    if (r.how) bits.push(t("rc.how.new"));
    const full = L === "ru" ? `${title(base)} «${r.name}»` : `${title(base)} “${r.name}”`;
    return {
      ...base, id: r.id, version: r, foreign: !!foreign, baseTitle: title(base), tag: t(foreign ? "rc.tag.by" : "rc.tag"),
      name_ru: full, name_en: L === "ru" ? "" : full, strength: r.s || base.strength, image: null, ingredients,
      instructions: r.how || base.instructions, description: "", variations: [],
      i18n: r.how ? Object.fromEntries(Object.entries(base.i18n || {}).map(([l, v]) => [l, { ...v, instructions: "" }])) : base.i18n,
      removedText: removed.length ? t("rc.removed", { n: removed.join(", ") }) : "", diff: bits.join("; ") || t("rc.same"),
    };
  }

  /* ---------- кнопки в окне коктейля ---------- */
  const mine = cid => window.ACC.state.recipes.filter(r => byId[r.id] && (!cid || r.c === cid)).map(r => byId[r.id]);
  const PEN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.2L16.6 4.2a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.2 19z"/></svg>`;
  const btn = (act, id, key, icon = "", cls = "") =>
    `<button type="button" class="acc-btn ${cls}" data-rc="${act}" data-id="${esc(id)}">${icon}${esc(t(key))}</button>`;
  /** Кнопки для окна: у коктейля «Своя версия», у своей версии правка и удаление, у чужой сохранение.
      Возврат к исходному рецепту стоит отдельно, над названием (common.js). */
  function buttonsHTML(c) {
    if (!c.version) return btn("new", c.id, "rc.new", PEN);
    return c.foreign ? btn("copy", c.id, "rc.save.copy")
      : btn("edit", c.id, "rc.edit", PEN) + btn("del", c.id, "rc.del", "", "danger");
  }

  /* ---------- карточки версий на месте картинки ----------
     Первой стоит картинка исходного рецепта, за ней свои версии, последней карточка «Своя версия».
     Листаем пальцем (обычная прокрутка с привязкой), стрелками, точками или клавишами. Вместе с карточкой
     меняются состав и приготовление, всё остальное в окне относится к исходному коктейлю. */
  const DOTS = 8;                                       // если карточек больше, вместо точек показываем счётчик
  function cardsHTML(c, list) {
    const cap = (name, more = "") => `<div class="rc-cap"><b>${esc(name)}</b>${more}</div>`;
    const slides = [
      B.thumbHTML(c, { badge: true }) + (list.length ? cap(t("rc.base")) : ""),
      ...list.map(v => B.thumbHTML(v, { badge: true }) + cap(v.version.name,
        `<span>${esc(v.tag)}</span><button type="button" data-rc="open" data-id="${esc(v.id)}" aria-label="${esc(`${t("rc.open")}: ${v.version.name}`)}">${esc(t("rc.open"))}</button>`)),
      `<button type="button" class="thumb rc-add" data-rc="new" data-id="${esc(c.id)}"><span><i aria-hidden="true">+</i><b>${esc(t("rc.new"))}</b><small>${esc(t("rc.add.hint"))}</small></span></button>`,
    ];
    const names = [t("rc.base"), ...list.map(v => v.version.name), t("rc.new")];
    const arrow = (d, key, path) => `<button type="button" class="rc-arrow ${key}" data-step="${d}" aria-label="${esc(t("rc." + key))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
    return `<div class="rc-cards" role="group" aria-label="${esc(t("rc.cards"))}">
      <div class="rc-track">${slides.map(s => `<div class="rc-slide">${s}</div>`).join("")}</div>
      ${arrow(-1, "prev", "m14.5 6-6 6 6 6")}${arrow(1, "next", "m9.5 6 6 6-6 6")}
      <div class="rc-dots">${slides.length > DOTS ? `<span></span>` : names.map((n, i) => `<button type="button" data-go="${i}" aria-label="${esc(n)}"></button>`).join("")}</div>
    </div>`;
  }
  function bindCards(box, recipe, c, list) {
    const track = box.querySelector(".rc-track"), slides = [...track.children], last = slides.length - 1;
    const dots = [...box.querySelectorAll("[data-go]")], count = box.querySelector(".rc-dots span");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let cur = -1, shown = c, jump = false, timer;
    function show(i) {
      if (i === cur || !slides[i]) return;
      cur = i;
      slides.forEach((s, k) => { s.inert = k !== i; });
      dots.forEach((d, k) => { if (k === i) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
      if (count) count.textContent = `${i + 1} / ${slides.length}`;
      box.querySelectorAll("[data-step]").forEach(b => b.setAttribute("aria-disabled", !slides[i + +b.dataset.step]));
      const v = list[i - 1] || c;                       // у последней карточки своего рецепта нет, показываем исходный
      if (v !== shown) { shown = v; recipe.innerHTML = B.recipeHTML(v); }
    }
    const at = () => Math.round(track.scrollLeft / (track.clientWidth || 1));
    const place = behavior => track.scrollTo({ left: cur * track.clientWidth, behavior });
    // прокрутка затихла: после нажатия доводим её до выбранной карточки, после пальца выбираем ту, что на экране
    const settle = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!track.clientWidth) return;
        if (jump) { jump = false; if (at() !== cur) place("instant"); } else show(at());
      }, 250);
    };
    function go(i) {
      i = Math.max(0, Math.min(last, i));
      jump = true;                                      // пролетая мимо карточек, их рецепты не показываем
      show(i);
      place(calm.matches ? "instant" : "smooth");
      settle();
    }
    track.addEventListener("scroll", () => { if (!jump) show(at()); settle(); }, { passive: true });
    for (const n of ["pointerdown", "wheel"]) track.addEventListener(n, () => { jump = false; }, { passive: true });
    box.addEventListener("click", e => {
      const b = e.target.closest("[data-step], [data-go]");
      if (b) go(b.dataset.go ? +b.dataset.go : cur + +b.dataset.step);
    });
    box.addEventListener("keydown", e => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!d) return;
      e.preventDefault();
      if (track.contains(e.target)) box.querySelector(`[data-step="${d}"]`).focus({ preventScroll: true });   // ушедшая карточка фокус не держит
      go(cur + d);
    });
    show(0);
  }
  document.addEventListener("bar:cocktail", e => {
    const c = byId[e.detail.id];
    if (c.drink || c.version) return;
    const row = e.detail.modal.querySelector(".modal-row"), list = mine(c.id);
    row.querySelector(".thumb").outerHTML = cardsHTML(c, list);
    bindCards(row.querySelector(".rc-cards"), row.querySelector(".modal-recipe"), c, list);
  });

  /* ---------- черновик: окно можно закрыть случайно, поэтому правки не теряем ---------- */
  const DRAFT = "bar.draft";
  const draft = {
    get(key) { try { const d = JSON.parse(localStorage.getItem(DRAFT)); return d && d.key === key ? d.form : null; } catch (_) { return null; } },
    set(key, form) { try { localStorage.setItem(DRAFT, JSON.stringify({ key, form })); } catch (_) { /* приватный режим */ } },
    del(key) { if (this.get(key)) try { localStorage.removeItem(DRAFT); } catch (_) { /* ignore */ } },
  };

  /* ---------- редактор ---------- */
  function rowHTML(x) {
    const shown = x.n ? rawName(resolve(x.n)) : "", list = !x.u || units.includes(x.u) ? units : [x.u, ...units];
    return `<li class="rc-row" data-n="${esc(x.n)}" data-shown="${esc(shown)}" ${x.o ? "data-o" : ""}>
      <input data-f="n" list="rcIngs" maxlength="${LEN.ing}" value="${esc(shown)}" aria-label="${esc(t("rc.ing.name"))}" placeholder="${esc(t("rc.ing.name"))}" autocomplete="off">
      <input data-f="a" inputmode="decimal" maxlength="${LEN.amount}" value="${esc(x.a)}" aria-label="${esc(t("rc.ing.amt"))}" autocomplete="off">
      <select data-f="u" aria-label="${esc(t("rc.ing.unit"))}"><option value="" ${x.u ? "" : "selected"}>${esc(t("rc.unit.none"))}</option>${list.map(u =>
        `<option value="${esc(u)}" ${u === x.u ? "selected" : ""}>${esc(term(u))}</option>`).join("")}</select>
      <button type="button" class="rc-x" data-rm-row aria-label="${esc(t("rc.ing.rm", { name: shown }))}">×</button></li>`;
  }
  function openEditor(cid, rid) {
    const base = byId[cid], old = rid ? byId[rid].version : null, key = `${cid}/${rid || ""}`;
    const modal = document.querySelector(".modal-back.open .modal");
    if (!base || !modal) return;
    const saved = draft.get(key);
    const form = saved || (old ? { ...old, how: old.how || field(base, "instructions") } : {
      name: "", s: base.strength, how: field(base, "instructions"), note: "",
      ing: base.ingredients.map(i => ({ n: i.name, a: i.amount, u: i.unit, ...(i.optional && { o: true }) })),
    });
    modal.innerHTML = `
      <button class="modal-close" aria-label="${esc(t("modal.close"))}">×</button>
      <div class="modal-head"><h2>${esc(t(old ? "rc.title.edit" : "rc.title", { name: title(base) }))}</h2>
        ${saved ? `<p class="rc-draft" role="status">${esc(t("rc.draft"))}</p>` : ""}</div>
      <form class="rc-form" novalidate>
        <div class="rc-top">
          <label><span>${esc(t("rc.name"))}</span><input name="title" maxlength="${LEN.name}" value="${esc(form.name)}" placeholder="${esc(t("rc.name.ph"))}" autocomplete="off"></label>
          <label><span>${esc(t("rc.strength"))}</span><select name="s">${STRENGTH_ORDER.map(s =>
            `<option value="${esc(s)}" ${s === (form.s || base.strength) ? "selected" : ""}>${esc(tagText("strength", s))}</option>`).join("")}</select></label>
        </div>
        <fieldset><legend>${esc(t("rc.ing"))}</legend>
          <ul class="rc-rows">${form.ing.map(rowHTML).join("")}</ul>
          <button type="button" class="acc-btn" data-add-row>+ ${esc(t("rc.ing.add"))}</button></fieldset>
        <label><span>${esc(t("rc.how"))}</span><textarea name="how" rows="4" maxlength="${LEN.how}">${esc(form.how)}</textarea></label>
        <label><span>${esc(t("rc.note"))}</span><textarea name="note" rows="2" maxlength="${LEN.note}" placeholder="${esc(t("rc.note.ph"))}">${esc(form.note)}</textarea>
          <small>${esc(t("rc.note.hint"))}</small></label>
        <p class="form-err" role="alert" hidden></p>
        <div class="acc-buttons"><button class="btn" type="submit">${esc(t("rc.save"))}</button>
          <button class="btn ghost" type="button" data-cancel>${esc(t("rc.cancel"))}</button></div>
        <datalist id="rcIngs">${Object.keys(DATA.ingredients).map(ingName).sort(cmp).map(n => `<option value="${esc(n)}">`).join("")}</datalist>
      </form>`;
    const f = modal.querySelector(".rc-form"), rows = f.querySelector(".rc-rows"), addBtn = f.querySelector("[data-add-row]");
    const read = () => ({
      name: f.elements.title.value.trim(), s: f.elements.s.value, how: f.elements.how.value.trim(), note: f.elements.note.value.trim(),
      ing: [...rows.children].map(li => {
        const v = k => li.querySelector(`[data-f="${k}"]`).value.trim(), n = v("n");
        // нетронутое название оставляем как было, введённое приводим к известному ингредиенту
        return { n: n === li.dataset.shown ? li.dataset.n : resolve(n).name, a: v("a"), u: v("u"), ...("o" in li.dataset && { o: true }) };
      }),
    });
    const changed = () => {
      if ([...rows.querySelectorAll('[data-f="n"]')].some(x => x.value.trim())) f.querySelector(".form-err").hidden = true;
      addBtn.disabled = rows.children.length >= LEN.rows; draft.set(key, read());
    };
    function addRow() {
      if (rows.children.length >= LEN.rows) return;
      rows.insertAdjacentHTML("beforeend", rowHTML({ n: "", a: "", u: units[0] }));
      rows.lastElementChild.querySelector("input").focus();
      changed();
    }
    const leave = id => { draft.del(key); B.openCocktail(id); };
    f.addEventListener("input", changed);
    f.addEventListener("keydown", e => {               // Enter в составе ведёт к следующей строке, а не сохраняет
      const li = e.key === "Enter" && e.target.closest(".rc-row");
      if (!li || e.target.tagName === "BUTTON") return;
      e.preventDefault();
      if (li.nextElementSibling) li.nextElementSibling.querySelector("input").focus(); else addRow();
    });
    f.addEventListener("click", e => {
      const rm = e.target.closest("[data-rm-row]");
      if (rm) { rm.closest("li").remove(); changed(); addBtn.focus({ preventScroll: true }); }
      if (e.target.closest("[data-add-row]")) addRow();
      if (e.target.closest("[data-cancel]")) leave(rid || cid);
    });
    f.addEventListener("submit", e => {
      e.preventDefault();
      const v = read(), err = f.querySelector(".form-err");
      if (v.how === field(base, "instructions").trim()) v.how = "";
      if (!v.ing.some(x => x.n)) { err.textContent = t("rc.err.empty"); err.hidden = false; return; }
      const id = window.ACC.saveRecipe({ ...v, id: rid, c: cid, created: old ? old.created : Date.now() });
      if (id) leave(id);
    });
    addBtn.disabled = rows.children.length >= LEN.rows;
    document.querySelector(".modal-back").scrollTop = 0;
    (window.APP.touch ? modal.querySelector(".modal-close") : f.elements.title).focus({ preventScroll: true });
  }

  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-rc]");
    if (!b) return;
    const id = b.dataset.id, c = byId[id], A = window.ACC;
    if (!c) return;
    switch (b.dataset.rc) {
      case "open": return B.openCocktail(id);
      case "new": return openEditor(id);
      case "edit": return openEditor(c.version.c, id);
      case "copy": { const own = A.copyRecipe(c.version); if (own) B.openCocktail(own); return; }
      case "del":
        if (!confirm(t("rc.del.ask", { name: c.version.name }))) return;
        A.mutate({ t: "unrecipe", id });
        B.openCocktail(c.version.c);
    }
  });

  window.RECIPES = { build, clean, mine, buttonsHTML };
})();
