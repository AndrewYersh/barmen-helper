/* Страница «Избранное»: вкладки «Избранное» и «Недавние». Данные — из account.js (window.ACC). */
(function () {
  const { byId, esc, t, openCocktail, readHash, writeHash, plural } = window.BAR;
  const A = window.ACC;
  const $ = id => document.getElementById(id);
  const TABS = ["fav", "recent"];
  const word = k => plural(k, ["коктейль", "коктейля", "коктейлей"], ["cocktail", "cocktails"]);

  let tab = TABS.includes(readHash().tab) ? readHash().tab : "fav";

  const empty = (b, text) => `<div class="empty"><b>${esc(b)}</b>${esc(text)}</div>`;
  const grid = (ids, rm) => `<div class="grid">${ids.map(id => A.cardHTML(byId[id],
    rm ? `<span class="card-rm" role="button" tabindex="0" data-rm="${esc(id)}">${esc(t("favs.rm"))}</span>` : "")).join("")}</div>`;

  function render() {
    const counts = { fav: A.favs.length, recent: A.recent().length };
    $("favTabs").innerHTML = TABS.map(k => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}"
      class="${k === tab ? "on" : ""}">${esc(t("favs.tab." + k))}<span class="n">${counts[k]}</span></button>`).join("");
    let html;
    if (tab === "fav") {
      const ids = A.favs;
      html = ids.length
        ? `<div class="cab-list-head"><span class="count">${ids.length} ${word(ids.length)}</span></div>${grid(ids, true)}`
        : empty(t("favs.empty"), t("favs.empty.text"));
    } else {
      const ids = A.recent();
      html = ids.length
        ? `<div class="cab-list-head"><p class="muted">${esc(t("favs.recent.text", { n: ids.length }))}</p>
            <button class="clear-btn" data-clear-recent>${esc(t("favs.recent.clear"))}</button></div>${grid(ids, false)}`
        : empty(t("favs.recent.empty"), t("favs.recent.empty.text"));
    }
    $("favBody").innerHTML = html;
    writeHash({ tab: tab === "fav" ? "" : tab });
  }

  $("favTabs").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");
    if (b) { tab = b.dataset.tab; render(); }
  });
  $("favBody").addEventListener("click", e => {
    const rm = e.target.closest("[data-rm]");
    if (rm) { e.preventDefault(); e.stopPropagation(); return A.toggleFav(rm.dataset.rm, false); }
    if (e.target.closest("[data-clear-recent]")) return A.clearRecent();
    const c = e.target.closest(".card");
    if (c) openCocktail(c.dataset.id);
  });
  $("favBody").addEventListener("keydown", e => {
    const rm = (e.key === "Enter" || e.key === " ") && e.target.closest("[data-rm]");
    if (rm) { e.preventDefault(); e.stopPropagation(); A.toggleFav(rm.dataset.rm, false); }
  }, true);
  window.addEventListener("hashchange", () => {
    const h = readHash().tab;
    const nt = TABS.includes(h) ? h : "fav";
    if (nt !== tab) { tab = nt; render(); }
  });

  A.on(render);
  window.BAR.onModal = null;
  render();
})();
