/* Дневник: календарь выпитого, сводка, записи по дням и коктейли с оценками и заметками.
   Данные берём из account.js (window.ACC), сами записи правятся в окне коктейля. */
(function () {
  const I = window.I18N;
  const { DATA, byId, esc, norm, title, openCocktail, readHash, writeHash, glassSVG, plural, cmp, L } = window.BAR;
  const A = window.ACC, D = window.DRINKS, R = window.RECIPES;
  const $ = id => document.getElementById(id);

  I.add({
    ru: {
      "title.diary": "Дневник — Барная карта",
      "di.text": "Записывайте выпитое, ставьте оценки и оставляйте заметки. Дневник и оценки видите только вы.",
      "di.guest": "Вы не вошли, поэтому дневник хранится только на этом устройстве.", "di.signin": "Войти",
      "di.view": "Вид", "di.view.days": "По дням", "di.view.drinks": "Список",
      "di.sum.month": "За месяц", "di.sum.all": "Всего", "di.sum.uniq": "Разных", "di.sum.top": "Чаще всего",
      "di.prev": "Предыдущий месяц", "di.next": "Следующий месяц", "di.cal": "Календарь",
      "di.add": "Записать: {d}", "di.add.ph": "Начните вводить название…",
      "di.allmonth": "показать весь месяц", "di.rm": "удалить", "di.rm.aria": "Удалить запись: {name}, {d}",
      "di.empty": "В дневнике пока пусто",
      "di.empty.text": "Найдите коктейль или напиток в поле «Записать», выберите вид под ним или нажмите «Выпил(а)» в окне коктейля.",
      "di.groups": "Напитки", "di.more": "показать все ({n})", "di.less": "свернуть",
      "di.done": "Записано: {name}, {d}", "di.undo": "отменить",
      "di.kind": "Показывать", "di.kind.all": "Всё", "di.kind.cocktail": "Коктейли",
      "di.empty.month": "В этом месяце записей нет.", "di.empty.day": "В этот день записей нет.",
      "di.empty.drinks": "Здесь появятся коктейли и напитки, которые вы записали, оценили или к которым оставили заметку.",
      "di.sort": "Сначала", "di.sort.rate": "с высокой оценкой", "di.sort.count": "самые частые", "di.sort.recent": "недавние",
    },
    en: {
      "title.diary": "Diary — Bar Map",
      "di.text": "Log what you drink, rate it and leave notes. Only you can see your diary and ratings.",
      "di.guest": "You are not signed in, so the diary is stored on this device only.", "di.signin": "Sign in",
      "di.view": "View", "di.view.days": "By day", "di.view.drinks": "All drinks",
      "di.sum.month": "This month", "di.sum.all": "Total", "di.sum.uniq": "Different", "di.sum.top": "Most often",
      "di.prev": "Previous month", "di.next": "Next month", "di.cal": "Calendar",
      "di.add": "Add an entry: {d}", "di.add.ph": "Start typing a name…",
      "di.allmonth": "show the whole month", "di.rm": "delete", "di.rm.aria": "Delete entry: {name}, {d}",
      "di.empty": "Your diary is empty",
      "di.empty.text": "Find a cocktail or a drink in the “Add an entry” field, pick a kind below it, or press “Had it” in a cocktail window.",
      "di.groups": "Drinks", "di.more": "show all ({n})", "di.less": "show less",
      "di.done": "Added: {name}, {d}", "di.undo": "undo",
      "di.kind": "Show", "di.kind.all": "All", "di.kind.cocktail": "Cocktails",
      "di.empty.month": "No entries this month.", "di.empty.day": "No entries on this day.",
      "di.empty.drinks": "Cocktails and drinks you have logged, rated or added a note to will show up here.",
      "di.sort": "Show first", "di.sort.rate": "highest rated", "di.sort.count": "most frequent", "di.sort.recent": "most recent",
    },
  });
  const t = I.t;
  const SORTS = ["rate", "count", "recent"];
  const word = n => plural(n, ["запись", "записи", "записей"], ["entry", "entries"]);
  const kindOf = id => byId[id].drink ? byId[id].group : "cocktail";
  const FEW = 12;                                 // сколько видов показываем в группе сразу

  const h = readHash();
  let view = h.view === "drinks" ? "drinks" : "days";
  let sort = SORTS.includes(h.sort) ? h.sort : "rate";
  let day = "";                                   // выбранный в календаре день или весь месяц
  let month = A.today().slice(0, 7);              // "2026-12"
  let query = "";
  let group = "", groupIds = [], more = false;    // раскрытая группа напитков
  let done = null, doneTimer = null;              // последняя запись, несколько секунд её можно отменить
  let kind = "";                                  // что показываем в календаре и списке, пусто значит всё

  const monthName = m => {
    const s = A.parseDay(m + "-01").toLocaleDateString(L, { month: "long", year: "numeric" }).replace(/\s*г\.$/, "");
    return s[0].toUpperCase() + s.slice(1);
  };
  function shift(m, k) {
    const d = A.parseDay(m + "-01");
    return A.isoDay(new Date(d.getFullYear(), d.getMonth() + k, 1)).slice(0, 7);
  }
  const countBy = (list, key) => list.reduce((m, e) => m.set(e[key], (m.get(e[key]) || 0) + 1), new Map());

  /* ---------- сводка ---------- */
  function summary(all) {
    const by = countBy(all, "c");
    // при равенстве выигрывает более высокая оценка, затем более свежая запись
    const top = [...by].sort((a, b) => b[1] - a[1] || A.rate(b[0]) - A.rate(a[0]))[0];
    const cell = (k, v, cls = "") => `<div class="${cls}"><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
    $("diSum").innerHTML = cell(t("di.sum.month"), all.filter(e => e.d.startsWith(A.today().slice(0, 7))).length)
      + cell(t("di.sum.all"), all.length) + cell(t("di.sum.uniq"), by.size)
      + cell(t("di.sum.top"), top ? `<button type="button" data-open="${esc(top[0])}">${esc(title(byId[top[0]]))}</button>` : "—", "wide");
  }

  /* ---------- календарь ---------- */
  function calendar(all) {
    const [y, m] = month.split("-").map(Number);
    const by = countBy(all.filter(e => e.d.startsWith(month)), "d");
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate(), now = A.today();
    // 1 января 2024 года было понедельником
    const week = [0, 1, 2, 3, 4, 5, 6].map(i => `<span>${esc(new Date(2024, 0, 1 + i).toLocaleDateString(L, { weekday: "short" }))}</span>`).join("");
    let cells = "<i></i>".repeat(lead);
    for (let k = 1; k <= days; k++) {
      const d = `${month}-${String(k).padStart(2, "0")}`, n = by.get(d) || 0;
      cells += `<button type="button" data-day="${d}" class="${n ? "n" + Math.min(n, 3) : ""}${d === day ? " on" : ""}${d === now ? " now" : ""}"
        aria-pressed="${d === day}" aria-label="${esc(A.dayName(d))}${n ? `: ${n} ${word(n)}` : ""}" ${d > now ? "disabled" : ""}>${k}</button>`;
    }
    $("diCal").innerHTML = `
      <div class="cal-head">
        <button type="button" data-month="-1" aria-label="${esc(t("di.prev"))}">‹</button>
        <b aria-live="polite">${esc(monthName(month))}</b>
        <button type="button" data-month="1" aria-label="${esc(t("di.next"))}" ${month >= now.slice(0, 7) ? "disabled" : ""}>›</button>
      </div>
      <div class="cal-week" aria-hidden="true">${week}</div>
      <div class="cal-days">${cells}</div>`;
  }

  /* ---------- быстрая запись ---------- */
  function suggestions() {
    const split = s => norm(s).split(/[^\p{L}\p{N}']+/u).filter(Boolean), ws = split(query), q = ws.join(" ");
    if (!q) return "";
    // сначала точные совпадения и начала слов; напиткам оставляем место, иначе по слову «виски» их вытеснят коктейли
    const rank = c => { const n = split(title(c)).join(" "); return n === q ? 0 : n.startsWith(q) ? 1 : 2; };
    const pick = (list, n) => list.filter(c => { const n = norm(c.name_ru + " " + c.name_en); return ws.every(w => n.includes(w)); })
      .sort((a, b) => rank(a) - rank(b)).slice(0, n);
    return [...pick([...R.mine(), ...DATA.cocktails], 6), ...pick(D.all, 5)].map(c => sug(c, title(c))).join("");
  }
  const sug = (c, name) => `<button type="button" class="sug${c.drink ? " drink" : ""}" data-log="${esc(c.id)}">${esc(name)}<span>+</span></button>`;

  /* ---------- напитки по группам ---------- */
  function openGroup(g) {
    group = g === group ? "" : g;
    more = false;
    if (!group) return;
    // порядок считаем при открытии, чтобы кнопки не прыгали после нажатия: свои частые, затем ходовые в коктейлях
    const my = countBy(A.drinks(), "c"), use = d => window.BAR.usage(d.canon);
    const own = group === "liqueur" || group === "strong";
    groupIds = D.of(group).map((d, i) => [d, i]).sort(([a, i], [b, j]) =>
      (my.get(b.id) || 0) - (my.get(a.id) || 0) || (own ? use(b) - use(a) : 0) || i - j).map(([d]) => d.id);
  }
  function groups() {
    const ids = more ? groupIds : groupIds.slice(0, FEW);
    return `<div class="di-kinds" role="group" aria-label="${esc(t("di.groups"))}">${D.groups.map(g =>
      `<button type="button" class="tag g-base ${g === group ? "on" : ""}" aria-expanded="${g === group}" data-group="${g}">${esc(t("dr." + g))}</button>`).join("")}</div>
      ${group ? `<div class="coll-sug">${ids.map(id => sug(byId[id], byId[id].short)).join("")}
        ${groupIds.length > FEW ? `<button type="button" class="clear-btn" data-more>${esc(more ? t("di.less") : t("di.more", { n: groupIds.length }))}</button>` : ""}</div>` : ""}`;
  }
  const doneHTML = () => done && A.state.log.some(e => e.id === done.id) && byId[done.c]
    ? `${esc(t("di.done", { name: title(byId[done.c]), d: A.dayName(done.d) }))} <button type="button" class="clear-btn" data-undo>${esc(t("di.undo"))}</button>` : "";

  function showDone() {
    const msg = doneHTML() || "", box = $("diDone");
    if (box.dataset.id === (msg && done.id)) return;       // не перечитываем то же сообщение вслух при каждой отрисовке
    box.dataset.id = msg && done.id;
    box.innerHTML = msg;
    clearTimeout(doneTimer);
    if (msg) doneTimer = setTimeout(() => { done = null; showDone(); }, 7000);
  }

  /* ---------- фильтр по виду ---------- */
  function kinds(ids) {
    const have = new Set(ids.map(kindOf)), list = ["cocktail", ...D.groups].filter(k => have.has(k));
    if (list.length < 2) return "";
    return `<div class="cab-chips" role="group" aria-label="${esc(t("di.kind"))}">${["", ...list].map(k =>
      `<button type="button" class="tag g-occasion ${k === kind ? "on" : ""}" aria-pressed="${k === kind}" data-kind="${k}">${esc(
        t(!k ? "di.kind.all" : k === "cocktail" ? "di.kind.cocktail" : "dr." + k))}</button>`).join("")}</div>`;
  }

  /* ---------- записи по дням ---------- */
  const empty = (b, text) => `<div class="empty">${b ? `<b>${esc(b)}</b>` : ""}${esc(text)}</div>`;
  function entry(e) {
    const c = byId[e.c];
    return `<li class="di-row">
      <button type="button" class="di-open" data-open="${esc(c.id)}">
        <span class="mini">${glassSVG(c, { mini: true })}</span>
        <span class="di-txt"><b>${esc(title(c))}</b>${c.drink ? `<span class="di-kind">${esc(c.kind)}</span>` : ""}${A.note(c.id) ? `<span class="di-note">${esc(A.note(c.id))}</span>` : ""}</span>
      </button>
      ${A.starsHTML(c.id)}
      <button type="button" class="clear-btn danger" data-rm="${esc(e.id)}"
        aria-label="${esc(t("di.rm.aria", { name: title(c), d: A.dayName(e.d) }))}">${esc(t("di.rm"))}</button>
    </li>`;
  }
  function days(all) {
    if (!all.length) return empty(t("di.empty"), t("di.empty.text"));
    const list = all.filter(e => (day ? e.d === day : e.d.startsWith(month)));
    const head = `<div class="cab-list-head"><h2>${esc(day ? A.dayName(day) : monthName(month))}</h2>
      <span class="count">${list.length} ${word(list.length)}</span>
      ${day ? `<button type="button" class="clear-btn" data-allmonth>${esc(t("di.allmonth"))}</button>` : ""}</div>`;
    if (!list.length) return head + empty("", t(day ? "di.empty.day" : "di.empty.month"));
    return head + [...countBy(list, "d").keys()].map(d => `
      ${day ? "" : `<h3 class="di-day">${esc(A.dayName(d))}</h3>`}
      <ul class="di-list">${list.filter(e => e.d === d).map(entry).join("")}</ul>`).join("");
  }

  /* ---------- коктейли и напитки с оценками и заметками ---------- */
  const touched = all => [...new Set([...all.map(e => e.c), ...Object.keys(A.state.rates), ...Object.keys(A.state.notes)])].filter(id => byId[id]);
  function cocktails(all) {
    const by = countBy(all, "c"), last = {};
    all.forEach(e => { last[e.c] = last[e.c] || e.d; });      // записи отсортированы, первой идёт свежая
    const ids = touched(all).filter(id => !kind || kindOf(id) === kind);
    if (!ids.length) return empty(t("di.empty"), t("di.empty.drinks"));
    const n = id => by.get(id) || 0, r = A.rate, fresh = (a, b) => cmp(last[b] || "", last[a] || "");
    const order = {
      rate: (a, b) => r(b) - r(a) || n(b) - n(a) || fresh(a, b),
      count: (a, b) => n(b) - n(a) || r(b) - r(a) || fresh(a, b),
      recent: (a, b) => fresh(a, b) || r(b) - r(a),
    }[sort];
    return `<div class="cab-chips"><span class="muted">${esc(t("di.sort"))}</span>${SORTS.map(k =>
      `<button type="button" class="tag g-occasion ${k === sort ? "on" : ""}" aria-pressed="${k === sort}" data-sort="${k}">${esc(t("di.sort." + k))}</button>`).join("")}</div>
      <div class="grid">${ids.sort(order).map(id => A.cardHTML(byId[id],
        `<div class="card-mine">${A.starsText(id)}${n(id) ? `<span>${n(id)} ${esc(A.timesWord(n(id)))}</span>` : ""}</div>${A.noteHTML(id)}`)).join("")}</div>`;
  }

  /* ---------- отрисовка ---------- */
  // после перерисовки возвращаем фокус на кнопку с тем же номером внутри блока
  function focusKey() {
    const a = document.activeElement;
    if (!a || !$("diary").contains(a) || a.tagName !== "BUTTON") return null;
    const box = a.closest("[id]"), i = [...box.querySelectorAll("button")].indexOf(a);
    return () => { const b = box.querySelectorAll("button")[i]; if (b) b.focus({ preventScroll: true }); };
  }
  function render() {
    const back = focusKey(), all = A.drinks(), ids = view === "days" ? all.map(e => e.c) : touched(all);
    if (kind && !ids.some(id => kindOf(id) === kind)) kind = "";     // последнюю запись этого вида удалили
    const some = kind ? all.filter(e => kindOf(e.c) === kind) : all;
    $("diGuest").hidden = !!(A.auth || A.held);
    $("diHeld").hidden = !A.held;
    $("diHeld").firstElementChild.textContent = A.held ? t("acc.held", { login: A.held }) : "";
    document.querySelectorAll("#diView [data-view]").forEach(b => {
      b.classList.toggle("on", b.dataset.view === view);
      b.setAttribute("aria-pressed", b.dataset.view === view);
    });
    summary(all);
    calendar(some);
    $("diSide").hidden = view === "drinks";
    $("diary").classList.toggle("solo", view === "drinks");
    $("diAddLabel").textContent = t("di.add", { d: A.dayName(day || A.today()) });
    $("diSug").innerHTML = suggestions();
    $("diGroups").innerHTML = groups();
    showDone();
    $("diBody").innerHTML = kinds(ids) + (view === "days" ? days(some) : cocktails(all));
    A.refreshStars();
    writeHash({ view: view === "drinks" ? view : "", sort: view === "drinks" && sort !== "rate" ? sort : "" });
    if (back) back();
  }

  document.querySelector(".page").addEventListener("click", e => {
    const g = s => e.target.closest(s);
    let el;
    if ((el = g("[data-open]"))) return openCocktail(el.dataset.open);
    if ((el = g(".card"))) return openCocktail(el.dataset.id);
    if ((el = g("[data-view]"))) { view = el.dataset.view; return render(); }
    if ((el = g("[data-sort]"))) { sort = el.dataset.sort; return render(); }
    if ((el = g("[data-month]"))) { month = shift(month, +el.dataset.month); day = ""; return render(); }
    if ((el = g("[data-day]"))) { day = day === el.dataset.day ? "" : el.dataset.day; return render(); }
    if (g("[data-allmonth]")) { day = ""; return render(); }
    if ((el = g("[data-group]"))) { openGroup(el.dataset.group); return render(); }
    if (g("[data-more]")) { more = !more; return render(); }
    if ((el = g("[data-kind]"))) { kind = el.dataset.kind; return render(); }
    if (g("[data-undo]")) { const id = done.id; done = null; return A.undoDrink(id); }
    if ((el = g("[data-rm]"))) return A.mutate({ t: "undrink", id: el.dataset.rm });
    if ((el = g("[data-log]"))) {
      const c = el.dataset.log, d = day || A.today(), typed = !!el.closest("#diSug");
      query = $("diQ").value = "";
      if (!day) month = A.today().slice(0, 7);    // запись получит сегодняшнюю дату, поэтому показываем текущий месяц
      if (kind && kindOf(c) !== kind) kind = "";  // иначе новой записи не будет видно
      const id = A.drink(c, d);
      if (id) done = { id, c, d };
      render();
      if (typed) $("diQ").focus({ preventScroll: true });
    }
  });
  $("diQ").addEventListener("input", e => { query = e.target.value; $("diSug").innerHTML = suggestions(); });

  A.on(render);
  A.pull(true);
  render();
})();
