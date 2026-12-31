/* Главная: сетка карточек с поиском и панелью тегов (finder.js). */
(function () {
  const { DATA, esc, thumbHTML, openCocktail, closeModal, readHash, writeHash, t, term, field, title, subtitle } = window.BAR;
  const $ = id => document.getElementById(id);
  let openId = "", found = [], last = "";
  const F = window.FINDER({ pool: () => DATA.cocktails, onChange: () => render() });
  const saveHash = () => writeHash({ ...F.hash(), c: openId });

  function cardHTML(c) {
    const short = (field(c, "description") || field(c, "instructions")).split(/(?<=[.!?])\s/)[0];
    const flavors = c.flavor.slice(0, 4).map(f => `<span class="tag sm static g-flavor">${esc(term(f))}</span>`).join("");
    const by = F.via(c);
    const sub = by ? t("card.var", { name: by }) : [subtitle(c), term(c.base_spirit)].filter(Boolean).join(", ");
    return `<button class="card" data-id="${esc(c.id)}">
      ${thumbHTML(c, { badge: true, fav: true })}
      <div class="card-body">
        <h3 class="card-title">${esc(title(c))}</h3>
        <div class="card-sub">${esc(sub)}</div>
        <p class="card-desc">${esc(short)}</p>
        <div class="card-tags">${flavors}</div>
      </div>
    </button>`;
  }

  function render() {
    const list = found = F.sorted(DATA.cocktails.filter(F.matches));
    $("lucky").hidden = list.length < 2;
    F.draw(list);
    $("grid").innerHTML = list.length
      ? list.map(cardHTML).join("")
      : F.emptyHTML(t("results.empty.text"));
    saveHash();
  }

  $("lucky").addEventListener("click", () => {
    const rest = found.filter(c => c.id !== last);
    last = rest[Math.floor(Math.random() * rest.length)].id;
    openCocktail(last);
  });
  $("skip").addEventListener("click", () => { const c = document.querySelector("#grid .card"); if (c) c.focus(); });
  $("grid").addEventListener("click", e => {
    const card = e.target.closest(".card");
    if (card) openCocktail(card.dataset.id);
  });
  window.BAR.onModal = id => { openId = id || ""; saveHash(); };
  window.BAR.onTagClick = key => {
    F.add(key);
    (F.mobile ? document.querySelector(".results-head") : $("tagPanel"))
      .scrollIntoView({ behavior: window.BAR.smooth(), block: "start" });
  };

  // ссылка с фильтрами открыта в этой же вкладке. Свои изменения адреса (writeHash, «Назад» из окна) пропускаем
  window.addEventListener("hashchange", () => {
    const h = readHash(), now = { ...F.hash(), c: openId };
    if (["tags", "q", "c"].every(k => (h[k] || "") === now[k])) return;
    closeModal();
    F.load(h);
    render();
    if (h.c) openCocktail(h.c);
  });

  /* ---------- старт ---------- */
  const h = readHash();
  F.load(h);
  render();
  if (h.c) openCocktail(h.c);
})();
