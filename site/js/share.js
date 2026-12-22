/* Общая подборка по ссылке share.html?s=<код>: только чтение и «Сохранить себе». */
(function () {
  const I = window.I18N;
  const { byId, esc, openCocktail, plural, L } = window.BAR;
  const A = window.ACC;
  const box = document.getElementById("shareBody");

  I.add({
    ru: {
      "sh.by": "Подборка от {login}", "sh.updated": "обновлена {d}",
      "sh.save": "Сохранить себе", "sh.saved": "Сохранено в кабинете →",
      "sh.missing": "Подборка не найдена",
      "sh.missing.text": "Ссылку закрыли или в ней опечатка. Попросите автора прислать её ещё раз.",
      "sh.offline": "Не удалось загрузить подборку — нет связи с сервером.",
      "sh.note": "Заметка от {login}",
      "sh.empty": "В подборке пока нет коктейлей.",
      "sh.loading": "Загружаем подборку…",
    },
    en: {
      "sh.by": "A collection by {login}", "sh.updated": "updated {d}",
      "sh.save": "Save a copy", "sh.saved": "Saved to your profile →",
      "sh.missing": "Collection not found",
      "sh.missing.text": "The link was closed or has a typo. Ask the author to send it again.",
      "sh.offline": "Could not load the collection — no connection to the server.",
      "sh.note": "Note by {login}",
      "sh.empty": "This collection has no cocktails yet.",
      "sh.loading": "Loading the collection…",
    },
  });
  const t = I.t;

  const slug = new URLSearchParams(location.search).get("s") || "";
  let data = null, savedId = null;

  const authorNote = id => {
    const text = (data.notes || {})[id];
    return text ? `<p class="card-note by"><b>${esc(t("sh.note", { login: data.author }))}</b>${esc(text)}</p>` : "";
  };
  // на карточке заметка обрезана, в окне коктейля показываем целиком
  document.addEventListener("bar:cocktail", e => {
    const { id, modal } = e.detail;
    if (data && authorNote(id)) modal.querySelector(".modal-head").insertAdjacentHTML("beforeend", authorNote(id));
  });

  function render() {
    if (!data) return;
    const ids = data.items.filter(id => byId[id]);
    const d = new Date(data.updated * 1000).toLocaleDateString(L, { day: "numeric", month: "long", year: "numeric" });
    document.title = `${data.title} — ${t("title.share").split(" — ").pop()}`;
    box.innerHTML = `
      <div class="builder-head share-head">
        <div>
          <div class="muted">${esc(t("sh.by", { login: data.author }))}, ${esc(t("sh.updated", { d }))}</div>
          <h1>${esc(data.title)}</h1>
          ${data.desc ? `<p class="share-desc">${esc(data.desc)}</p>` : ""}
          <span class="count">${ids.length} ${plural(ids.length, ["коктейль", "коктейля", "коктейлей"], ["cocktail", "cocktails"])}</span>
        </div>
        ${savedId ? `<a class="btn ghost" href="cabinet.html#tab=colls&coll=${esc(savedId)}">${esc(t("sh.saved"))}</a>`
          : ids.length ? `<button class="btn" data-save>${esc(t("sh.save"))}</button>` : ""}
      </div>
      ${ids.length ? `<div class="grid">${ids.map(id => A.cardHTML(byId[id], authorNote(id))).join("")}</div>`
        : `<div class="empty">${esc(t("sh.empty"))}</div>`}`;
  }

  box.addEventListener("click", e => {
    const card = e.target.closest(".card");
    if (card) return openCocktail(card.dataset.id);
    if (e.target.closest("[data-save]")) {
      savedId = A.createColl(data.title, data.items.filter(id => byId[id]), data.desc);
      render();
    }
  });
  A.on(render);   // сердечки на карточках

  async function load() {
    box.innerHTML = `<div class="empty">${esc(t("sh.loading"))}</div>`;
    if (!/^[A-Za-z0-9_\-]{8,20}$/.test(slug))
      return void (box.innerHTML = `<div class="empty"><b>${esc(t("sh.missing"))}</b>${esc(t("sh.missing.text"))}</div>`);
    try {
      data = await A.api("share/" + encodeURIComponent(slug));
      render();
    } catch (e) {
      box.innerHTML = e.status === 404
        ? `<div class="empty"><b>${esc(t("sh.missing"))}</b>${esc(t("sh.missing.text"))}</div>`
        : `<div class="empty">${esc(t("sh.offline"))}</div>`;
    }
  }
  load();
})();
