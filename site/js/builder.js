/* Конструктор: ингредиенты и их сочетания. */
(function () {
  const { DATA, esc, norm, catColor, ingCategory, glassSVG, openCocktail, closeModal, readHash, writeHash, sheet, infoBtn, keepFocus,
          t, term, ingName, title, cmp, plural } = window.BAR;
  const $ = id => document.getElementById(id);
  const GRAPH_N = 12;   // соседей на схеме
  const LIST_N = 20;    // соседей в списке

  // уникальные базовые ингредиенты каждого коктейля
  const sets = DATA.cocktails.map(c => ({ c, ing: new Set(c.ingredients.flatMap(i => i.canon)) }));
  const total = new Map();
  for (const s of sets) for (const i of s.ing) total.set(i, (total.get(i) || 0) + 1);

  const inWord = n => plural(n, ["коктейле", "коктейлях", "коктейлях"], ["cocktail", "cocktails"]);
  let sel = [];   // выбранный набор
  let excl = [];  // исключённые: коктейли с ними не показываем
  let filter = "";

  /* ---------- расчёт ---------- */
  function analyse() {
    const hits = sets.filter(s => sel.every(i => s.ing.has(i)) && !excl.some(i => s.ing.has(i)));
    const partners = new Map();
    for (const s of hits) for (const i of s.ing) if (!sel.includes(i)) partners.set(i, (partners.get(i) || 0) + 1);
    const ranked = [...partners.entries()].sort((a, b) =>
      b[1] - a[1] || (total.get(b[0]) - total.get(a[0])) || cmp(ingName(a[0]), ingName(b[0])));
    return { hits, ranked };
  }

  /* ---------- левая панель ---------- */
  function renderList() {
    const f = norm(filter).trim();
    let html = "";
    for (const cat of DATA.categories) {
      const names = Object.keys(DATA.ingredients)
        .filter(n => DATA.ingredients[n].category === cat && (!f || window.BAR.ingFind(n, f)))
        .sort((a, b) => (total.get(b) || 0) - (total.get(a) || 0) || cmp(ingName(a), ingName(b)));
      if (!names.length) continue;
      html += `<div class="cat-title"><span class="cat-dot" style="background:${catColor(cat)}"></span>${esc(term(cat))}</div>`;
      html += names.map(n => `<button class="ing-item ${sel.includes(n) ? "on" : excl.includes(n) ? "ex" : ""}" data-ing="${esc(n)}">
          <span class="nm">${esc(ingName(n))}</span><span class="n">${total.get(n) || 0}</span>
          <span class="add" data-add="${esc(n)}" role="button" tabindex="0" title="${t("builder.add")}" aria-label="${esc(t("builder.node.aria", { name: ingName(n) }))}">+</span>
          <span class="add exc" data-exc="${esc(n)}" role="button" tabindex="0" title="${t("builder.exclude")}" aria-label="${esc(t("builder.exclude.name", { name: ingName(n) }))}">−</span></button>`).join("");
    }
    $("ingList").innerHTML = html || `<p style="color:var(--muted);padding:12px">${t("builder.nothing")}</p>`;
  }

  /* ---------- схема ---------- */
  function graphSVG(ranked, hits) {
    const small = window.matchMedia("(max-width: 760px), (max-height: 500px)").matches;   // телефон: крупнее подписи — меньше круг
    const W = 740, C = W / 2, R = small ? 150 : 210, CR = small ? 56 : 62, FS = small ? 22 : 14;
    const top = ranked.slice(0, GRAPH_N);
    if (!top.length) {   // соседей нет — набор всё равно в центре, чтобы из него можно было убрать лишнее
      return `<svg viewBox="0 0 ${W} ${W}" role="group" aria-label="${t("builder.graph.aria")}">
        ${centerSVG(C, CR, FS, C - 90)}
        <text x="${C}" y="${W - 40}" text-anchor="middle" fill="#a8988a" style="font-size:${FS + 2}px">${t("builder.graph.none")}</text></svg>`;
    }
    const max = top[0][1];
    const pos = top.map(([name, n], i) => {
      const a = -Math.PI / 2 + (i / top.length) * Math.PI * 2;
      return { name, n, a, x: C + R * Math.cos(a), y: C + R * Math.sin(a), r: 12 + 14 * (n / max) };
    });
    // длинную подпись, которая не помещается до края, делим на две строки, а если и этого мало, уменьшаем
    const LS = small ? 24 : 15;
    function label(name, x, y, anchor) {
      const room = (anchor === "start" ? W - x : anchor === "end" ? x : 2 * Math.min(x, W - x)) - 4, width = s => s.length * LS * .56;
      const words = name.split(" ");
      let ls = [name];
      if (width(name) > room) for (let i = 1; i < words.length; i++) {
        const two = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
        if (ls.length === 1 || Math.max(...two.map(width)) < Math.max(...ls.map(width))) ls = two;
      }
      const fs = Math.min(LS, LS * room / Math.max(...ls.map(width)));
      const top = y - (ls.length - 1) * fs * (anchor === "middle" && y < C ? 1.1 : anchor === "middle" ? 0 : .55);
      return ls.map((l, i) => `<text x="${x}" y="${top + i * fs * 1.1}" text-anchor="${anchor}" style="font-size:${fs.toFixed(1)}px">${esc(l)}</text>`).join("");
    }
    // связи между соседями (внутри найденных коктейлей)
    let cross = "";
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      const k = hits.filter(s => s.ing.has(pos[i].name) && s.ing.has(pos[j].name)).length;
      if (k >= 2) cross += `<line x1="${pos[i].x}" y1="${pos[i].y}" x2="${pos[j].x}" y2="${pos[j].y}"
        stroke="#efe3d1" stroke-opacity="${Math.min(.05 + k * .03, .22)}" stroke-width="1"/>`;
    }
    const edges = pos.map(p => `<line x1="${C}" y1="${C}" x2="${p.x}" y2="${p.y}"
        stroke="${catColor(ingCategory(p.name))}" stroke-opacity="${.25 + .55 * p.n / max}"
        stroke-width="${1.5 + 8 * p.n / max}" stroke-linecap="round"/>`).join("");
    const nodes = pos.map(p => {
      const cos = Math.cos(p.a), sin = Math.sin(p.a);
      const anchor = cos > .3 ? "start" : cos < -.3 ? "end" : "middle";
      const lx = p.x + cos * (p.r + 8), ly = p.y + sin * (p.r + 8) + (Math.abs(cos) <= .3 ? (sin > 0 ? 12 : -4) : 4);
      return `<g class="node" data-add-ing="${esc(p.name)}" tabindex="0" role="button" aria-label="${esc(t("builder.node.aria", { name: ingName(p.name) }))}">
        <title>${esc(t("builder.node.tip", { name: ingName(p.name), n: p.n, word: inWord(p.n) }))}</title>
        <circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${catColor(ingCategory(p.name))}" fill-opacity=".9" stroke="#120f0d" stroke-width="3"/>
        <text x="${p.x}" y="${p.y + 4}" text-anchor="middle" class="cnt" style="fill:#1a1310;font-weight:600">${p.n}</text>
        ${label(ingName(p.name), lx, ly, anchor)}</g>`;
    }).join("");
    return `<svg viewBox="0 0 ${W} ${W}" role="group" aria-label="${t("builder.graph.aria")}">
      ${cross}${edges}${centerSVG(C, CR, FS, R - 44)}${nodes}</svg>`;
  }

  /** Выбранный набор в центре схемы: у каждого ингредиента свой кружок с «×» — клик убирает его. */
  // ext — сколько места от центра до соседей: под него подгоняем размер кружков
  function centerSVG(C, CR, FS, ext) {
    const items = [...sel.map(n => [n, false]), ...excl.map(n => [n, true])];   // [имя, исключён]
    const k = items.length;
    const gap = k === 1 ? 0 : k === 2 ? 1.08 : 1.06 / Math.sin(Math.PI / k);                // кружки не перекрываются
    const nr = k === 1 ? CR : Math.min(k === 2 ? CR * .8 : CR * .7, ext / (gap + 1));          // радиус кружка
    const ring = nr * gap;
    const fs = Math.min(FS, nr * .44);
    const perLine = Math.max(4, Math.floor(nr * 1.75 / (fs * .56)));                      // символов в строке
    const fit = s => s.length > perLine ? s.slice(0, perLine - 1) + "…" : s;
    function lines(name) {
      if (name.length <= perLine) return [name];
      const words = name.split(" ");
      if (words.length === 1) return [fit(name)];
      // делим на две строки как можно ровнее
      let best = null;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
        const score = Math.max(a.length, b.length);
        if (!best || score < best[2]) best = [a, b, score];
      }
      return [fit(best[0]), fit(best[1])];
    }
    const nodes = items.map(([n, ex], i) => {
      const a = -Math.PI / 2 + (i / k) * Math.PI * 2 + (k === 2 ? Math.PI / 2 : 0);
      const x = C + ring * Math.cos(a), y = C + ring * Math.sin(a);
      const ls = lines(ingName(n));
      const text = ls.map((l, j) => `<text x="${x}" y="${y + fs / 3 + (j - (ls.length - 1) / 2) * fs * 1.2}"
          text-anchor="middle" style="font-size:${fs.toFixed(1)}px">${esc(l)}</text>`).join("");
      const br = Math.max(9, nr * .26), bx = x + nr * .72, by = y - nr * .72;
      const d = nr * .62;   // зачёркивание исключённого
      return `<g class="node center${ex ? " ex" : ""}" data-remove="${esc(n)}" tabindex="0" role="button"
          aria-label="${esc(t(ex ? "builder.ex.aria" : "builder.center.aria", { name: ingName(n) }))}">
        <title>${esc(t(ex ? "builder.ex.tip" : "builder.center.tip", { name: ingName(n) }))}</title>
        <circle class="body" cx="${x}" cy="${y}" r="${nr}" fill="${ex ? "#2b221d" : "#e0a458"}" stroke="#120f0d" stroke-width="4"/>
        ${text}
        ${ex ? `<path class="strike" d="M${x - d} ${y + d}L${x + d} ${y - d}"/>` : ""}
        <g class="x"><circle cx="${bx}" cy="${by}" r="${br}"/>
          <path d="M${bx - br * .38} ${by - br * .38}L${bx + br * .38} ${by + br * .38}M${bx + br * .38} ${by - br * .38}L${bx - br * .38} ${by + br * .38}"/></g>
      </g>`;
    }).join("");
    return `<circle cx="${C}" cy="${C}" r="${ring + nr + 10}" fill="none" stroke="#e0a458" stroke-opacity=".3"/>${nodes}`;
  }

  /* ---------- правая панель ---------- */
  function renderDetail() {
    const box = $("detail");
    if (!sel.length && !excl.length) {
      const popular = [...total.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
      box.innerHTML = `<div class="placeholder-start"><div>
        <b>${t("builder.start.title")}</b>
        ${t("builder.start.text")}
        <div class="mini-cards" style="justify-content:center;margin-top:16px">
          ${popular.map(([n, k]) => `<button class="tag" data-pick="${esc(n)}">${esc(ingName(n))}<span class="n">${k}</span></button>`).join("")}
        </div></div></div>`;
      return;
    }
    const { hits, ranked } = analyse();
    const max = ranked.length ? ranked[0][1] : 1;
    const chips = sel.map(n => `<span class="set-chip"><span class="cat-dot" style="background:${catColor(ingCategory(n))}"></span>
        ${esc(ingName(n))}${infoBtn(n)}<button data-remove="${esc(n)}" aria-label="${esc(t("builder.remove", { name: ingName(n) }))}">×</button></span>`)
      .join(`<span class="set-plus">+</span>`)
      + excl.map((n, i) => {
        // «без:» склеен с первым чипом, чтобы подпись не оставалась одна в конце строки
        const chip = `<span class="set-chip ex"><span class="ex-mark" aria-hidden="true">⊘</span>${esc(ingName(n))}${infoBtn(n)}<button
          data-remove="${esc(n)}" aria-label="${esc(t("builder.ex.aria", { name: ingName(n) }))}">×</button></span>`;
        return i ? chip : `<span class="set-group"><span class="label without">${t("builder.without")}</span>${chip}</span>`;
      }).join("");
    const pairs = ranked.slice(0, LIST_N).map(([n, k]) => `<button class="pair" data-add-ing="${esc(n)}"
        title="${t("builder.pair.tip", { k, n: hits.length, word: plural(hits.length, ["коктейля", "коктейлей", "коктейлей"], ["cocktail", "cocktails"]), p: Math.round(100 * k / hits.length) })}">
        <span class="nm"><span class="cat-dot" style="background:${catColor(ingCategory(n))}"></span><span>${esc(ingName(n))}</span></span>
        <span class="bar"><i style="width:${100 * k / max}%;background:${catColor(ingCategory(n))}"></i></span>
        <span class="v">${k}</span>
        <span class="pair-ex" data-exc-ing="${esc(n)}" role="button" tabindex="0"
          title="${esc(t("builder.exclude.name", { name: ingName(n) }))}" aria-label="${esc(t("builder.exclude.name", { name: ingName(n) }))}">−</span></button>`).join("");
    const cocktails = hits.map(s => `<button class="mini-card" data-id="${esc(s.c.id)}">
        <span class="ph">${s.c.image ? "" : glassSVG(s.c, { mini: true })}</span>${esc(title(s.c))}</button>`).join("");

    box.innerHTML = `
      <div class="set-bar"><span class="label">${t("builder.set")}</span>${chips}
        ${sel.length + excl.length > 1 ? `<button class="clear-btn" data-reset>${t("builder.reset")}</button>` : ""}</div>
      <div class="detail-grid">
        <div>
          <div class="graph-box">${graphSVG(ranked, hits)}</div>
          <div class="graph-hint">${t("builder.hint")}</div>
        </div>
        <div>
          <h4 class="section-title">${t("builder.pairs")}</h4>
          <div class="pairs">${pairs || `<p style="color:var(--muted)">${t("builder.pairs.none")}</p>`}</div>
        </div>
      </div>
      <h4 class="section-title" style="margin-top:26px">${t("builder.in", { n: hits.length, word: inWord(hits.length) })}</h4>
      <div class="mini-cards">${cocktails || `<span style="color:var(--muted)">${t(excl.length ? "builder.in.none.ex" : "builder.in.none")}</span>`}</div>`;
  }

  const picker = sheet(document.querySelector(".ing-panel"), { title: t("builder.ingredients"), anchor: $("builder") });
  function render() {
    const back = keepFocus($("builder"));
    renderList();
    renderDetail();
    back();
    picker.setLabel(`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg><span class="lbl">${sel.length || excl.length ? esc([sel.map(ingName).join(" + "), ...excl.map(n => "− " + ingName(n))].filter(Boolean).join("  ")) : t("builder.ingredients")}</span><span class="chev">▾</span>`);
    writeHash({ ing: sel.join(","), ex: excl.join(",") });
  }

  /* ---------- события ---------- */
  const add = n => { excl = excl.filter(x => x !== n); if (!sel.includes(n)) sel.push(n); render(); };
  const exclude = n => { sel = sel.filter(x => x !== n); if (!excl.includes(n)) excl.push(n); render(); };
  const drop = n => { sel = sel.filter(x => x !== n); excl = excl.filter(x => x !== n); render(); };   // снять выбор или исключение
  const only = n => { sel = [n]; excl = excl.filter(x => x !== n); render(); };   // исключения сохраняем

  $("ingQ").addEventListener("input", e => { filter = e.target.value; renderList(); });
  $("ingList").addEventListener("click", e => {
    const item = e.target.closest("[data-ing]");
    if (!item) return;
    if (e.target.closest("[data-add]")) return add(item.dataset.ing);
    if (e.target.closest("[data-exc]")) return exclude(item.dataset.ing);
    picker.closeOnMobile();
    only(item.dataset.ing);
  });
  $("ingList").addEventListener("keydown", e => {
    const b = (e.key === "Enter" || e.key === " ") && e.target.closest("[data-add], [data-exc]");
    if (b) { e.preventDefault(); b.click(); }          // «+» и «−» лежат внутри кнопки, и сама она сработать не должна
  });
  $("detail").addEventListener("click", e => {
    const t = e.target;
    const x = t.closest("[data-exc-ing]");
    if (x) return exclude(x.dataset.excIng);
    const a = t.closest("[data-add-ing]");
    if (a) return add(a.dataset.addIng);
    const r = t.closest("[data-remove]");
    if (r) return drop(r.dataset.remove);
    if (t.closest("[data-reset]")) { sel = []; excl = []; return render(); }
    const p = t.closest("[data-pick]");
    if (p) return only(p.dataset.pick);
    const c = t.closest("[data-id]");
    if (c) openCocktail(c.dataset.id);
  });
  $("detail").addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const x = e.target.closest && e.target.closest("[data-exc-ing]");
    if (x) { e.preventDefault(); e.stopPropagation(); return exclude(x.dataset.excIng); }
    const a = e.target.closest && e.target.closest("[data-add-ing]");
    if (a) { e.preventDefault(); return add(a.dataset.addIng); }
    const r = e.target.closest && e.target.closest("g[data-remove]");   // кружок в центре схемы
    if (r) {
      e.preventDefault();
      drop(r.dataset.remove);
      $("detail").querySelector(".graph-box .node")?.focus();          // фокус не теряется
    }
  });

  /* ---------- компактная / развёрнутая панель ингредиентов ---------- */
  const KEY = "bar.ingPanelExpanded";
  function setExpanded(on) {
    $("builder").classList.toggle("compact", !on);
    $("ingToggle").setAttribute("aria-expanded", on);
    $("ingToggle").querySelector("b").textContent = on ? t("builder.collapse") : t("builder.expand");
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (_) { /* приватный режим */ }
  }
  $("ingToggle").addEventListener("click", () =>
    setExpanded($("builder").classList.contains("compact")));
  try { setExpanded(localStorage.getItem(KEY) === "1"); } catch (_) { setExpanded(false); }

  function fromHash() {
    const h = readHash();
    sel = [...new Set((h.ing || "").split(","))].filter(n => DATA.ingredients[n]);
    excl = [...new Set((h.ex || "").split(","))].filter(n => DATA.ingredients[n] && !sel.includes(n));
    closeModal();
    render();
  }
  window.addEventListener("hashchange", fromHash);
  fromHash();
})();
