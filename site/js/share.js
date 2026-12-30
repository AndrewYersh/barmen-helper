/* Общая подборка по ссылке share.html?s=<код>: только чтение и «Сохранить себе». */
(function () {
  const I = window.I18N;
  const { byId, esc, openCocktail, plural, L } = window.BAR;
  const A = window.ACC, F = window.COLLFILE, R = window.RECIPES;
  const box = document.getElementById("shareBody");

  I.add({
    ru: {
      "sh.by": "Подборка от {login}", "sh.updated": "обновлена {d}",
      "sh.file": "Подборка из файла", "sh.file.by": "Подборка из файла, подписана именем {login}", "sh.skip": "Нет в вашей версии приложения: {n}",
      "sh.nofile": "Файл подборки не открыт", "sh.nofile.text": "Выберите файл, который вам прислали.",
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
      "sh.file": "A collection from a file", "sh.file.by": "A collection from a file, signed as {login}", "sh.skip": "Missing in your version of the app: {n}",
      "sh.nofile": "No collection file is open", "sh.nofile.text": "Choose the file you were sent.",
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

  const params = new URLSearchParams(location.search);
  const slug = params.get("s") || "", file = params.get("file");   // код ссылки или подборка из файла
  let data = null, savedId = null;

  const authorNote = id => {
    const text = (data.notes || {})[id];               // имя автора в файле мог вписать кто угодно, поэтому за проверенное его не выдаём
    return text ? `<p class="card-note by"><b>${esc(data.author && !file ? t("sh.note", { login: data.author }) : t("cf.note"))}</b>${esc(text)}</p>` : "";
  };
  // на карточке заметка обрезана, в окне коктейля показываем целиком
  document.addEventListener("bar:cocktail", e => {
    const { id, modal } = e.detail;
    if (data && authorNote(id)) modal.querySelector(".modal-head").insertAdjacentHTML("beforeend", authorNote(id));
  });

  /** Версии рецептов автора показываем, но в свои они попадут только после сохранения. */
  function addVersions() {
    for (const r of (data.recipes || []).map(R.clean)) {
      let c = null;
      try { c = r && !byId[r.id] && R.build(r, true); } catch (e) { console.error(e); }      // испорченную версию пропускаем
      if (c) byId[r.id] = c;
    }
  }
  /** Копия подборки. У версий рецептов в ней будут уже свои id. */
  function saveCopy() {
    const ids = [];
    for (const id of data.items.filter(id => byId[id])) {
      const own = byId[id].foreign ? A.copyRecipe(byId[id].version) : id;
      if (!own) break;                        // достигнут предел своих версий, об этом уже сказали
      ids.push(own);
    }
    const left = data.items.filter(id => byId[id] && !byId[id].foreign && !ids.includes(id));
    return A.createColl(data.title, [...ids, ...left], data.desc);
  }

  function render() {
    if (!data) return;
    addVersions();
    const ids = data.items.filter(id => byId[id]);
    const d = new Date(data.updated * 1000).toLocaleDateString(L, { day: "numeric", month: "long", year: "numeric" });
    document.title = `${data.title} — ${t("title.share").split(" — ").pop()}`;
    box.innerHTML = `
      <div class="builder-head share-head">
        <div>
          <div class="muted">${esc(data.author ? t(file ? "sh.file.by" : "sh.by", { login: data.author }) : t("sh.file"))}${data.updated ? `, ${esc(t("sh.updated", { d }))}` : ""}</div>
          <h1>${esc(data.title)}</h1>
          ${data.desc ? `<p class="share-desc">${esc(data.desc)}</p>` : ""}
          <span class="count">${ids.length} ${plural(ids.length, ["коктейль", "коктейля", "коктейлей"], ["cocktail", "cocktails"])}</span>
          ${file && ids.length < data.items.length ? `<p class="muted">${esc(t("sh.skip", { n: data.items.length - ids.length }))}</p>` : ""}
        </div>
        ${savedId ? `<a class="btn ghost" href="cabinet.html#tab=colls&coll=${esc(savedId)}">${esc(t("sh.saved"))}</a>`
          : ids.length ? `<button class="btn" data-save>${esc(t("sh.save"))}</button>` : ""}
      </div>
      ${ids.length ? `<div class="grid">${ids.map(id => A.cardHTML(byId[id], authorNote(id))).join("")}</div>`
        : `<div class="empty">${esc(t("sh.empty"))}</div>`}`;
  }

  box.addEventListener("click", e => {
    if (e.target.closest("[data-openfile]")) return F.pick();
    const card = e.target.closest(".card");
    if (card) return openCocktail(card.dataset.id);
    if (e.target.closest("[data-save]")) {
      savedId = saveCopy();
      render();
    }
  });
  A.on(render);   // сердечки на карточках

  async function load() {
    box.innerHTML = `<div class="empty">${esc(t("sh.loading"))}</div>`;
    if (file) {
      data = await F.incoming(file).catch(() => null);
      if (data) return render();
      return void (box.innerHTML = `<div class="empty"><b>${esc(t("sh.nofile"))}</b>${esc(file === "shared" ? t("cf.bad") : t("sh.nofile.text"))}
        <p><button type="button" class="btn" data-openfile>${esc(t("cf.open"))}</button></p></div>`);
    }
    if (!/^[A-Za-z0-9_\-]{8,20}$/.test(slug))
      return void (box.innerHTML = `<div class="empty"><b>${esc(t("sh.missing"))}</b>${esc(t("sh.missing.text"))}</div>`);
    try {
      data = await A.api("share/" + encodeURIComponent(slug), { always: true });   // ссылку открыли сами, режим не важен
      render();
    } catch (e) {
      box.innerHTML = e.status === 404
        ? `<div class="empty"><b>${esc(t("sh.missing"))}</b>${esc(t("sh.missing.text"))}</div>`
        : `<div class="empty">${esc(t("sh.offline"))}</div>`;
    }
  }
  load();
})();
