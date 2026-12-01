/* Избранное и недавние — статическая версия для GitHub Pages: всё хранится только в браузере
   (localStorage), сервера нет. Подключается после common.js и до скрипта страницы. */
(function () {
  const I = window.I18N;
  const B = window.BAR;
  const { byId, esc, title, subtitle, term, field, thumbHTML } = B;

  I.add({
    ru: {
      "nav.favs": "Избранное", "title.favs": "Избранное — Барная карта",
      "acc.fav.add": "В избранное", "acc.fav.on": "В избранном", "acc.fav.remove": "Убрать из избранного",
      "favs.tab.fav": "Избранное", "favs.tab.recent": "Недавние",
      "favs.text": "Избранное и история просмотров хранятся только в этом браузере.",
      "favs.empty": "Здесь пока пусто", "favs.empty.text": "Нажмите сердечко на карточке коктейля или в его окне.",
      "favs.rm": "убрать",
      "favs.recent.text": "Последние {n} открытых коктейлей.", "favs.recent.clear": "Очистить историю",
      "favs.recent.empty": "Вы ещё не открывали коктейли",
      "favs.recent.empty.text": "Откройте любой рецепт в поиске — он появится здесь.",
    },
    en: {
      "nav.favs": "Favorites", "title.favs": "Favorites — Bar Map",
      "acc.fav.add": "Add to favorites", "acc.fav.on": "In favorites", "acc.fav.remove": "Remove from favorites",
      "favs.tab.fav": "Favorites", "favs.tab.recent": "Recent",
      "favs.text": "Favorites and viewing history are stored in this browser only.",
      "favs.empty": "Nothing here yet", "favs.empty.text": "Tap the heart on a cocktail card or in its window.",
      "favs.rm": "remove",
      "favs.recent.text": "The last {n} cocktails you opened.", "favs.recent.clear": "Clear history",
      "favs.recent.empty": "You haven't opened any cocktails yet",
      "favs.recent.empty.text": "Open any recipe in search — it will show up here.",
    },
  });
  const t = I.t;

  /* ---------- хранилище ---------- */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* приватный режим */ } },
  };
  const K = { fav: "bar.fav", recent: "bar.recent" };
  const MAX_FAV = 500, RECENT_MAX = 30;
  const known = ids => (Array.isArray(ids) ? ids : []).filter(id => typeof id === "string" && byId[id]);

  let favs = known(LS.get(K.fav, []));
  const listeners = new Set();
  const emit = () => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });

  const has = id => favs.includes(id);
  function toggleFav(id, on) {
    on = on ?? !has(id);
    favs = on ? [id, ...favs.filter(x => x !== id)].slice(0, MAX_FAV) : favs.filter(x => x !== id);
    LS.set(K.fav, favs);
    emit();
  }
  const recent = () => known(LS.get(K.recent, []));
  function pushRecent(id) {
    LS.set(K.recent, [id, ...LS.get(K.recent, []).filter(x => x !== id)].slice(0, RECENT_MAX));
  }
  // другая вкладка что-то поменяла — подхватываем
  window.addEventListener("storage", e => {
    if (e.key === K.fav) favs = known(LS.get(K.fav, []));
    if (e.key === K.fav || e.key === K.recent) emit();
  });

  /* ---------- сердечко ---------- */
  const HEART = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.6-4.6-9.4-9.5C1.4 7.6 3.6 4.3 7 4.3c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.3 4.4 6.5-1.8 4.9-9.4 9.5-9.4 9.5z"/></svg>`;
  function favBtn(id) {
    const on = has(id), label = t(on ? "acc.fav.remove" : "acc.fav.add");
    return `<span class="fav-btn${on ? " on" : ""}" role="button" tabindex="0" data-fav="${esc(id)}"
      aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(label)}">${HEART}</span>`;
  }
  function refreshHearts() {
    document.querySelectorAll("[data-fav]").forEach(el => {
      const on = has(el.dataset.fav), label = t(on ? "acc.fav.remove" : "acc.fav.add");
      el.classList.toggle("on", on);
      el.setAttribute("aria-pressed", on);
      el.setAttribute("aria-label", label); el.title = label;
      const txt = el.querySelector(".fav-txt");
      if (txt) txt.textContent = t(on ? "acc.fav.on" : "acc.fav.add");
    });
  }
  // перехват в фазе capture: сердечко живёт внутри кнопки-карточки и не должно открывать коктейль
  document.addEventListener("click", e => {
    const el = e.target.closest && e.target.closest("[data-fav]");
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    toggleFav(el.dataset.fav);
  }, true);
  document.addEventListener("keydown", e => {
    const el = (e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest("[data-fav]");
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    toggleFav(el.dataset.fav);
  }, true);

  /** Карточка коктейля — как в поиске, с сердечком. extra — HTML внизу карточки. */
  function cardHTML(c, extra = "") {
    const short = (field(c, "description") || field(c, "instructions") || "").split(/(?<=[.!?])\s/)[0];
    const flavors = c.flavor.slice(0, 3).map(f => `<span class="tag sm static g-flavor">${esc(term(f))}</span>`).join("");
    const sub = [subtitle(c), term(c.base_spirit)].filter(Boolean).join(" · ");
    return `<button class="card" data-id="${esc(c.id)}">
      ${thumbHTML(c, { badge: true, fav: true })}
      <div class="card-body">
        <h3 class="card-title">${esc(title(c))}</h3>
        <div class="card-sub">${esc(sub)}</div>
        <p class="card-desc">${esc(short)}</p>
        <div class="card-tags">${flavors}</div>
        ${extra}
      </div>
    </button>`;
  }

  /* ---------- окно коктейля: кнопка «В избранное» и запись в недавние ---------- */
  document.addEventListener("bar:cocktail", e => {
    const { id, modal } = e.detail;
    pushRecent(id);
    const head = modal.querySelector(".modal-head");
    if (!head) return;
    head.insertAdjacentHTML("beforeend", `<div class="acc-actions">
      <button type="button" class="acc-btn fav-big" data-fav="${esc(id)}">${HEART}<span class="fav-txt"></span></button></div>`);
    refreshHearts();
  });

  /* ---------- ссылка на избранное в шапке ---------- */
  function mountHeader() {
    const bar = document.querySelector(".topbar");
    if (!bar) return;
    let a = bar.querySelector(".acc-link");
    if (!a) {
      a = document.createElement("a");
      a.className = "acc-link";
      a.href = "favorites.html";
      bar.appendChild(a);
    }
    a.classList.toggle("active", /favorites\.html$/.test(location.pathname));
    a.title = t("nav.favs");
    a.setAttribute("aria-label", `${t("nav.favs")}: ${favs.length}`);
    a.innerHTML = `${HEART}<span>${favs.length || t("nav.favs")}</span>`;
    a.classList.toggle("in", favs.length > 0);
  }
  mountHeader();
  listeners.add(() => { refreshHearts(); mountHeader(); });

  window.ACC = {
    get favs() { return favs; }, has, toggleFav, recent, cardHTML, favBtn,
    clearRecent: () => { LS.set(K.recent, []); emit(); },
    on: fn => listeners.add(fn),
  };
  B.favBtn = favBtn;
})();
