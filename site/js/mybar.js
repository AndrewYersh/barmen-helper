/* Мой бар: отмечаем, что есть, — показываем, что из этого можно сделать.
   Правила подбора:
   - весь алкоголь рецепта должен быть в баре (строго);
   - безалкогольных ингредиентов может не хватать до MAX_MISS — тогда пометка «докупить»;
   - вода, лёд, сахар, соль считаются всегда доступными (BASICS);
   - ингредиенты «по желанию» не обязательны;
   - режим «только алкоголь»: учитываются только бутылки, остальное просто перечисляется;
   - «Искать в»: можно ограничить поиск коктейлями из отметок и подборок кабинета (несколько сразу).
   Подобранное можно искать и отбирать по тегам так же, как на главной (finder.js).
   Вкладка «Покупки»: список того, чего не хватает. Купленное одним нажатием переходит в бар. */
(function () {
  const { DATA, byId, esc, norm, catColor, ingCategory, thumbHTML, openCocktail, closeModal, sheet, infoBtn,
          t, term, ingName, title, subtitle, cmp, readHash, writeHash, keepFocus } = window.BAR;
  const S = window.SHELF, { isAlc, BASICS } = S;   // бар и покупки (shelf.js)
  const $ = id => document.getElementById(id);

  const MAX_MISS = 3;
  const UNLOCK_N = 8;
  const KEY_MODE = "bar.myBarMode", KEY_SCOPE = "bar.myBarScope";
  const A = window.ACC && window.ACC.state ? window.ACC : null;   // отметки и подборки (account.js), на статическом сайте их нет

  // по каждому коктейлю: обязательный алкоголь, прочее обязательное, всё (с опциональными)
  const rec = c => {
    const req = new Set(), all = new Set();
    for (const i of c.ingredients) for (const n of i.canon) {
      all.add(n);
      if (!i.optional) req.add(n);
    }
    // «джин или водка»: вместо базового ингредиента рецепт разрешает и другой
    const alt = new Map(c.ingredients.filter(i => i.alt).flatMap(i => i.canon.map(n => [n, i.alt])));
    const alc = [...req].filter(isAlc);
    const other = [...req].filter(n => !isAlc(n) && !BASICS.has(n));
    return { c, alt, alc, other, all: [...all].filter(n => !BASICS.has(n)) };
  };
  const recs = DATA.cocktails.map(rec);
  // свои версии рецептов учитываем, только когда ищем в отметках и подборках, куда их положили
  const inLists = only => only ? [...recs, ...window.RECIPES.mine().map(rec)].filter(r => only.has(r.c.id)) : recs;
  const total = new Map();
  for (const r of recs) for (const n of r.all) total.set(n, (total.get(n) || 0) + 1);

  let sel = S.bar;
  let tab = readHash().tab === "buy" ? "buy" : "bar";
  let mode = "all";   // "all" | "alc"
  let filter = "";
  let scope = new Set();  // id отметок и подборок, в которых ищем; пусто — во всех коктейлях

  function load() {
    try {
      mode = localStorage.getItem(KEY_MODE) === "alc" ? "alc" : "all";
      scope = new Set(JSON.parse(localStorage.getItem(KEY_SCOPE) || "[]"));
    } catch (_) { /* приватный режим */ }
  }
  function save() {
    try {
      localStorage.setItem(KEY_MODE, mode);
      localStorage.setItem(KEY_SCOPE, JSON.stringify([...scope]));
    } catch (_) { /* приватный режим */ }
  }

  /* ---------- где ищем ---------- */
  const lists = () => A ? [...A.state.lists, ...A.state.colls] : [];
  const scopeLists = () => lists().filter(l => scope.has(l.id));
  // множество id коктейлей из выбранных списков; null — ищем во всех
  function scopeSet() {
    const ls = scopeLists();
    if (!ls.length) return null;
    const s = new Set();
    for (const l of ls) for (const id of l.items) s.add(id);
    return s;
  }

  /* ---------- подбор ---------- */
  function match() {
    const only = scopeSet();
    const out = [];
    const unlock = new Map();   // ингредиент -> сколько коктейлей станут «можно сейчас»
    for (const r of inLists(only)) {
      const has = n => S.has(n) || (r.alt.get(n) || []).some(S.has);
      const lackAlc = r.alc.filter(n => !has(n));
      if (mode === "alc") {
        if (!r.alc.length) continue;
        const have = r.alc.filter(n => has(n));
        if (!have.length) continue;
        if (!lackAlc.length) out.push({ ...r, have, miss: [], need: r.other });
        else if (lackAlc.length === 1) unlock.set(lackAlc[0], (unlock.get(lackAlc[0]) || 0) + 1);
        continue;
      }
      const have = r.all.filter(n => has(n));
      if (!have.length) continue;
      const miss = r.other.filter(n => !has(n));
      const lack = [...lackAlc, ...miss];
      if (lack.length === 1) unlock.set(lack[0], (unlock.get(lack[0]) || 0) + 1);
      if (!lackAlc.length && miss.length <= MAX_MISS) out.push({ ...r, have, miss, need: [] });
    }
    out.sort((a, b) =>
      a.miss.length - b.miss.length ||
      b.alc.length - a.alc.length ||                 // сначала больше совпадений по алкоголю
      b.have.length - a.have.length ||
      (mode === "alc" ? a.need.length - b.need.length : 0) ||
      cmp(title(a.c), title(b.c)));
    const unl = [...unlock.entries()].filter(([n]) => !S.has(n) && DATA.ingredients[n])
      .sort((a, b) => b[1] - a[1] || cmp(ingName(a[0]), ingName(b[0]))).slice(0, UNLOCK_N);
    return { out, unl };
  }

  /* ---------- левая панель ---------- */
  function renderList() {
    const f = norm(filter).trim();
    let html = "";
    for (const cat of DATA.categories) {
      const names = Object.keys(DATA.ingredients)
        .filter(n => DATA.ingredients[n].category === cat && !BASICS.has(n) && (mode === "all" || isAlc(n)))
        .filter(n => !f || window.BAR.ingFind(n, f))
        .sort((a, b) => (total.get(b) || 0) - (total.get(a) || 0) || cmp(ingName(a), ingName(b)));
      if (!names.length) continue;
      const on = names.filter(n => sel.has(n)).length;
      html += `<div class="cat-title"><span class="cat-dot" style="background:${catColor(cat)}"></span>${esc(term(cat))}
        ${on ? `<span class="cat-on">${on}</span>` : ""}</div>`;
      html += names.map(n => `<button class="ing-item check ${sel.has(n) ? "on" : ""}" data-ing="${esc(n)}"
          role="checkbox" aria-checked="${sel.has(n)}">
          <span class="box" style="--c:${catColor(cat)}"></span>
          <span>${esc(ingName(n))}</span><span class="n">${total.get(n) || 0}</span>${infoBtn(n)}</button>`).join("");
    }
    $("barList").innerHTML = html || `<p style="color:var(--muted);padding:12px">${t("builder.nothing")}</p>`;
    const n = [...sel].filter(x => mode === "all" || isAlc(x)).length;
    $("barCount").innerHTML = n
      ? `${esc(t("mybar.selected", { n }))} <button class="clear-btn" data-clear>${t("mybar.clear")}</button>`
      : "";
  }

  /* ---------- выдача ---------- */
  const chip = (n, cls) => `<span class="need-chip ${cls}" data-ing-info="${esc(n)}" role="button" tabindex="0"><span class="cat-dot" style="background:${catColor(ingCategory(n))}"></span>${esc(ingName(n))}</span>`;

  function cardHTML(r) {
    const c = r.c;
    const sub = [c.version ? c.tag : subtitle(c), term(c.base_spirit)].filter(Boolean).join(", ");
    let extra = "";
    if (r.miss.length) extra = `<div class="need"><span class="lbl buy">${t("mybar.buy")}</span>${r.miss.map(n => chip(n, "buy")).join("")}</div>`;
    else if (r.need.length) extra = `<div class="need"><span class="lbl">${t("mybar.need")}</span>${r.need.map(n => chip(n, "")).join("")}</div>`;
    const flavors = c.flavor.slice(0, 3).map(f => `<span class="tag sm static g-flavor">${esc(term(f))}</span>`).join("");
    return `<button class="card ${r.miss.length ? "lacks" : ""}" data-id="${esc(c.id)}">
      ${thumbHTML(c, { badge: true, fav: true })}
      <div class="card-body">
        <h3 class="card-title">${esc(title(c))}</h3>
        <div class="card-sub">${esc(sub)}</div>
        ${extra}
        <div class="card-tags">${flavors}</div>
      </div></button>`;
  }

  /** Вместо выдачи только сообщение: искать пока не в чем. */
  function showNote(html) {
    F.closeSheet();
    $("barFind").hidden = true;
    $("barTop").innerHTML = "";
    $("barResults").innerHTML = html;
  }
  function renderResults() {
    const marked = [...sel].filter(n => mode === "all" || isAlc(n));
    pool = [];
    if (!marked.length) {
      const popular = [...total.entries()].filter(([n]) => mode === "all" || isAlc(n))
        .sort((a, b) => b[1] - a[1]).slice(0, 14);
      showNote(`<div class="placeholder-start"><div>
        <b>${t("mybar.start.title")}</b>${t(mode === "alc" ? "mybar.start.alc" : "mybar.start.text")}
        <div class="mini-cards" style="justify-content:center;margin-top:16px;max-width:620px">
          ${popular.map(([n, k]) => `<button class="tag" data-add="${esc(n)}">${esc(ingName(n))}<span class="n">${k}</span></button>`).join("")}
        </div></div></div>`);
      return;
    }
    const only = scopeSet();
    const inScope = only ? inLists(only).length : 0;
    if (only && !inScope) {
      showNote(`<div class="empty"><b>${t("mybar.empty.title")}</b>${esc(t("mybar.scope.empty"))}</div>`);
      return;
    }
    const { out, unl } = match();
    pool = out.map(r => r.c);
    if (!out.length) F.closeSheet();
    $("barFind").hidden = !out.length;
    const ready = out.filter(r => !r.miss.length).length;
    // числа выделяем отдельно: так они не теряются в тексте
    const num = (key, vars) => esc(t(key, Object.fromEntries(Object.keys(vars).map(k => ["" + k, "\u0000" + k]))))
      .replace(/\u0000(\w+)/g, (_, k) => `<b>${vars[k]}</b>`);
    const parts = mode === "alc"
      ? [num("mybar.summary.alc", { a: out.length })]
      : [num("mybar.summary.ready", { a: ready }), num("mybar.summary.buy", { b: out.length - ready })];
    const summary = parts.map(p => `<span>${p}</span>`).join("") +
      (only ? `<span class="bar-scope-note">${num("mybar.scope.in", { n: inScope })}</span>` : "");
    // при поиске подсказку, что докупить, прячем, чтобы найденное было сразу под строкой
    const unlock = unl.length && !(F.active && out.length) ? `<div class="unlock"><span class="lbl">${t("mybar.unlock")}</span>
        ${unl.map(([n, k]) => { const on = S.inBuy(n); return `<button type="button" class="tag sm ${on ? "on" : ""}" data-tobuy="${esc(JSON.stringify([n]))}" data-for=""
          aria-pressed="${on}" style="--c:${catColor(ingCategory(n))}" title="${esc(t("mybar.unlock.tip", { n: k }))}">${on ? "✓" : "+"} ${esc(ingName(n))}<span class="n">+${k}</span></button>`; }).join("")}
      </div>` : "";

    // порядок внутри групп прежний, но совпавшие по названию идут первыми
    const shown = F.active ? out.filter(r => F.matches(r.c)).map(r => [F.score(r.c), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]) : out;
    F.draw(shown.map(r => r.c));
    $("tagToggle").innerHTML = F.label();
    $("barFindHead").hidden = !F.active;
    let body = "";
    if (out.length && !shown.length) {
      body = F.emptyHTML(t("mybar.find.empty"));
    } else if (!out.length) {
      body = `<div class="empty"><b>${t("mybar.empty.title")}</b>${t(mode === "alc" ? "mybar.empty.alc" : "mybar.empty.text")}</div>`;
    } else if (mode === "alc") {
      body = `<div class="grid">${shown.map(cardHTML).join("")}</div>`;
    } else {
      for (let k = 0; k <= MAX_MISS; k++) {
        const part = shown.filter(r => r.miss.length === k);
        if (!part.length) continue;
        body += `<h4 class="section-title bar-group ${k ? "" : "ready"}">${t("mybar.group." + k)} <span>${part.length}</span></h4>
          <div class="grid">${part.map(cardHTML).join("")}</div>`;
      }
    }
    $("barTop").innerHTML = `<div class="bar-summary">${summary}</div>`;
    $("barResults").innerHTML = unlock + body;
  }

  function renderMode() {
    document.querySelectorAll("[data-mode]").forEach(b => {
      b.classList.toggle("on", b.dataset.mode === mode);
      b.setAttribute("aria-pressed", b.dataset.mode === mode);
    });
    $("modeHint").textContent = t("mybar.hint." + mode);
  }

  /* ---------- «Искать в» ---------- */
  const scopeBtn = $("scopeBtn"), scopeMenu = $("scopeMenu");
  function renderScope() {
    const wrap = scopeBtn.parentElement;
    wrap.hidden = !A;
    if (!A) return;
    const ls = scopeLists();
    const val = !ls.length ? ""
      : ls.length === 1 ? t("mybar.scope.one", { name: A.listName(ls[0]) }) : t("mybar.scope.n", { n: ls.length });
    scopeBtn.classList.toggle("on", ls.length > 0);
    scopeBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.6-4.6-9.4-9.5C1.4 7.6 3.6 4.3 7 4.3c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.3 4.4 6.5-1.8 4.9-9.4 9.5-9.4 9.5z"/></svg>
      <span class="lbl">${esc(t(val ? "mybar.scope.label" : "mybar.scope.all"))}</span>${val ? `<b>${esc(val)}</b>` : ""}<span class="chev">▾</span>`;
    if (!scopeMenu.hidden) renderScopeMenu();
  }
  function renderScopeMenu() {
    const known = l => l.items.filter(id => byId[id]).length;
    const row = l => `<label class="acc-check"><input type="checkbox" data-scope="${esc(l.id)}" ${scope.has(l.id) ? "checked" : ""}>
      <span>${esc(A.listName(l))}</span><i>${known(l)}</i></label>`;
    const sec = (key, arr) => `<div class="acc-menu-sec">${esc(t(key))}</div>` +
      (arr.length ? arr.map(row).join("") : `<div class="scope-none">${esc(t("mybar.scope.none"))}</div>`);
    const any = scopeLists().length > 0;
    scopeMenu.innerHTML = `
      <label class="acc-check"><input type="checkbox" data-scope-all ${any ? "" : "checked"}>
        <span>${esc(t("mybar.scope.allRow"))}</span><i>${DATA.cocktails.length}</i></label>
      ${sec("acc.menu.lists", A.state.lists)}
      ${sec("acc.menu.colls", A.state.colls)}
      <a class="acc-menu-foot" href="cabinet.html">${esc(t("acc.menu.cabinet"))}</a>`;
  }
  function showScope(on) {
    scopeMenu.hidden = !on;
    scopeBtn.setAttribute("aria-expanded", on);
    if (!on) return;
    renderScopeMenu();
    // не даём меню вылезти за край экрана
    scopeMenu.style.left = scopeMenu.style.right = "";
    const r = scopeMenu.getBoundingClientRect(), W = document.documentElement.clientWidth;
    if (r.left < 10) { scopeMenu.style.right = "auto"; scopeMenu.style.left = (10 - scopeBtn.getBoundingClientRect().left) + "px"; }
    else if (r.right > W - 10) scopeMenu.style.left = (W - 10 - r.right) + "px";
  }

  /* ---------- поиск среди подобранного ---------- */
  let pool = [];                                  // коктейли, которые подобрали из бара
  const F = window.FINDER({ pool: () => pool, onChange: () => { renderResults(); saveHash(); }, hideEmpty: true });
  const saveHash = () => writeHash({ tab: tab === "buy" ? tab : "", ...F.hash() });
  $("tagToggle").addEventListener("click", () => {
    const on = $("barFind").classList.toggle("tags-open");
    $("tagToggle").setAttribute("aria-expanded", on);
  });

  const picker = sheet(document.querySelector(".ing-panel"), { title: t("mybar.have"), anchor: document.querySelector(".builder") });
  function render() {
    const page = document.querySelector(".page"), back = keepFocus(page);
    sel = S.bar;
    renderTabs();
    renderBuy();
    renderMode();
    renderScope();
    const cnt = [...sel].filter(x => mode === "all" || isAlc(x)).length;
    picker.setLabel(`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg><span class="lbl">${t("mybar.have")}${cnt ? ` <span class="badge">${cnt}</span>` : ""}</span><span class="chev">▾</span>`);
    renderList();
    renderResults();
    back();
  }

  /* ---------- покупки ---------- */
  const FOR_N = 3;                                // сколько коктейлей показываем в строке «для»
  const catIndex = n => DATA.categories.indexOf(ingCategory(n));
  const buyList = () => S.buy.slice().sort((a, b) => catIndex(a.n) - catIndex(b.n) || cmp(ingName(a.n), ingName(b.n)));
  const buyFor = x => x.c.filter(id => byId[id]);
  let done = null, doneTimer = null;              // последняя покупка, несколько секунд её можно отменить

  function renderTabs() {
    $("barTabs").innerHTML = ["bar", "buy"].map(k => `<button type="button" role="tab" id="tab-${k}" data-tab="${k}" aria-selected="${k === tab}"
      class="${k === tab ? "on" : ""}">${esc(t("mybar.tab." + k))}${k === "buy" ? `<span class="n">${S.buy.length}</span>` : ""}</button>`).join("");
    document.querySelector(".page").classList.toggle("buying", tab === "buy");
    $("buyBox").hidden = tab !== "buy";
  }
  function renderBuy() {
    const list = buyList();
    const row = x => {
      const ids = buyFor(x), rest = ids.length - FOR_N;
      return `<li class="buy-row">
        <button type="button" class="buy-check" data-bought="${esc(x.n)}" aria-label="${esc(t("buy.got.aria", { name: ingName(x.n) }))}">
          <i style="--c:${catColor(ingCategory(x.n))}"></i></button>
        <div class="buy-txt"><button type="button" class="buy-name" data-ing-info="${esc(x.n)}">${esc(ingName(x.n))}</button>
          ${ids.length ? `<div class="buy-for">${esc(t("buy.for"))} ${ids.slice(0, FOR_N).map(id =>
            `<button type="button" data-id="${esc(id)}">${esc(title(byId[id]))}</button>`).join(", ")}${rest > 0 ? ` ${esc(t("buy.more", { n: rest }))}` : ""}</div>` : ""}</div>
        <button type="button" class="clear-btn danger" data-unbuy="${esc(x.n)}" aria-label="${esc(t("buy.rm.aria", { name: ingName(x.n) }))}">${esc(t("buy.rm"))}</button>
      </li>`;
    };
    $("buyList").innerHTML = list.length
      ? `<p class="buy-hint">${esc(t("buy.hint"))}</p><ul class="buy-list">${list.map(row).join("")}</ul>
         <div class="acc-buttons"><button type="button" class="btn" data-buy-send>${esc(t("buy.send"))}</button>
           <button type="button" class="btn ghost" data-buy-clear>${esc(t("buy.clear"))}</button></div>`
      : `<div class="empty"><b>${esc(t("buy.empty"))}</b>${esc(t("buy.empty.text"))}</div>`;
  }
  function say(html, ms = 7000) {
    clearTimeout(doneTimer);
    $("buyDone").innerHTML = html;
    if (html) doneTimer = setTimeout(() => { done = null; $("buyDone").innerHTML = ""; }, ms);
  }
  function bought(n) {
    done = { ...S.buy.find(x => x.n === n), had: S.bar.has(n) };
    S.change({ t: "bar", ns: [n], v: 1 });
    say(`${esc(t("buy.done", { name: ingName(n) }))} <button type="button" class="clear-btn" data-buy-undo>${esc(t("buy.undo"))}</button>`);
    const next = document.querySelector("#buyList [data-bought]") || $("tab-buy");
    next.focus({ preventScroll: true });          // нажатая строка исчезла, фокус оставляем в списке
  }
  async function send() {
    const text = t("buy.send.title") + "\n" + buyList().map(x => {
      const names = buyFor(x).map(id => title(byId[id]));
      return "• " + ingName(x.n) + (names.length ? ` (${names.join(", ")})` : "");
    }).join("\n");
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
      const a = document.createElement("textarea");           // без HTTPS буфер обмена доступен только так
      a.value = text; a.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(a); a.select();
      try { ok = document.execCommand("copy"); } catch (_) { /* не поддерживается */ }
      a.remove();
    }
    say(esc(t(ok ? "buy.copied" : "buy.copy.fail")));
  }
  $("barTabs").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");
    if (!b || b.dataset.tab === tab) return;
    tab = b.dataset.tab;
    saveHash();
    renderTabs();
    $("tab-" + tab).focus({ preventScroll: true });
  });
  window.addEventListener("hashchange", () => {
    const h = readHash(), now = { tab: tab === "buy" ? tab : "", ...F.hash() };
    if (["tab", "tags", "q"].every(k => (h[k] || "") === now[k])) return;      // адрес поменяли мы сами
    tab = h.tab === "buy" ? "buy" : "bar";
    F.load(h);
    render();
  });
  $("buyBox").addEventListener("click", e => {
    const g = s => e.target.closest(s);
    let el;
    if ((el = g("[data-bought]"))) return e.detail > 1 ? undefined : bought(el.dataset.bought);   // второй щелчок двойного попал бы в соседнюю строку
    if ((el = g("[data-unbuy]"))) {
      if (e.detail > 1) return;
      S.change({ t: "buy", ns: [el.dataset.unbuy], v: 0 });
      return ($("buyList").querySelector("[data-unbuy]") || $("tab-buy")).focus({ preventScroll: true });
    }
    if ((el = g("[data-id]"))) return openCocktail(el.dataset.id);
    if (g("[data-buy-send]")) return send();
    if (g("[data-buy-clear]")) { if (confirm(t("buy.clear.ask"))) S.change({ t: "buy", ns: S.buy.map(x => x.n), v: 0 }); return; }
    if (g("[data-buy-undo]") && done) {
      const d = done;
      done = null; say("");
      S.change(...(d.had ? [] : [{ t: "bar", ns: [d.n], v: 0 }]), { t: "buy", ns: [d.n], v: 1, c: d.c });
      ($("buyList").querySelector(`[data-bought="${CSS.escape(d.n)}"]`) || $("tab-buy")).focus({ preventScroll: true });
    }
  });
  // удержание Enter не должно скупить весь список
  $("buyBox").addEventListener("keydown", e => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });

  /* ---------- события ---------- */
  const toggle = n => S.change({ t: "bar", ns: [n], v: sel.has(n) ? 0 : 1 });

  $("barQ").addEventListener("input", e => { filter = e.target.value; renderList(); });
  $("barList").addEventListener("click", e => {
    const item = e.target.closest("[data-ing]");
    if (item) toggle(item.dataset.ing);
  });
  $("barCount").addEventListener("click", e => {
    if (!e.target.closest("[data-clear]")) return;
    const ns = [...sel].filter(n => mode === "all" || isAlc(n));
    S.change({ t: "bar", ns, v: 0 });
    showCleared(ns);
  });
  /** Бар стирается одним нажатием, поэтому несколько секунд его можно вернуть. */
  let clearedTimer = null;
  function showCleared(ns) {
    const box = $("barDone");
    clearTimeout(clearedTimer);
    box.innerHTML = ns ? `<span>${esc(t("mybar.cleared", { n: ns.length }))}</span><button type="button" class="clear-btn">${esc(t("mybar.cleared.undo"))}</button>` : "";
    if (!ns) return;
    box.querySelector("button").onclick = () => { showCleared(null); S.change({ t: "bar", ns, v: 1 }); };
    clearedTimer = setTimeout(showCleared, 10000, null);
  }
  $("barResults").addEventListener("click", e => {
    const a = e.target.closest("[data-add]");
    if (a) return S.change({ t: "bar", ns: [a.dataset.add], v: 1 });
    if (e.target.closest("[data-tobuy]")) return;             // покупки добавляет shelf.js
    const c = e.target.closest("[data-id]");
    if (c) openCocktail(c.dataset.id);
  });
  document.querySelector(".mode-switch").addEventListener("click", e => {
    const b = e.target.closest("[data-mode]");
    if (b && b.dataset.mode !== mode) { mode = b.dataset.mode; save(); render(); }
  });

  scopeBtn.addEventListener("click", () => showScope(scopeMenu.hidden));
  document.addEventListener("click", e => {
    if (!scopeMenu.hidden && !scopeBtn.parentElement.contains(e.target)) showScope(false);
  });
  scopeMenu.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.stopPropagation(); showScope(false); scopeBtn.focus(); }
  });
  scopeMenu.addEventListener("change", e => {
    if (e.target.matches("[data-scope-all]")) scope.clear();
    else {
      const cb = e.target.closest("[data-scope]");
      if (!cb) return;
      cb.checked ? scope.add(cb.dataset.scope) : scope.delete(cb.dataset.scope);
    }
    save();
    render();
  });
  // меняется бар, покупки, отметки или подборки (в том числе после синхронизации): пересчитываем
  S.on(() => {
    // удалённые списки убираем из выбора, но только когда данные уже есть
    const ids = new Set(lists().map(l => l.id));
    if (A) for (const id of [...scope]) if (!ids.has(id)) { scope.delete(id); save(); }
    render();
  });

  load();
  F.load(readHash());
  closeModal();
  render();
})();
