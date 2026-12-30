/* Подборка файлом: HTML-страница с рецептами, которую можно прочитать без приложения.
   Внутри неё лежит блок JSON, по нему приложение получателя сохраняет подборку себе. */
(function () {
  const I = window.I18N;
  const B = window.BAR;
  const { byId, esc, term, field, title, subtitle, rawName, L } = B;
  const A = window.ACC, R = window.RECIPES;

  I.add({
    ru: {
      "cf.note": "Заметка автора",
      "cf.how": "Чтобы сохранить подборку себе, откройте «Барную карту» и выберите в кабинете «Подборки», «Открыть файл».",
      "cf.bad": "Это не файл подборки или он повреждён. Попросите отправителя прислать его ещё раз.",
      "cf.open": "Открыть файл", "cf.brand": "Барная карта",
    },
    en: {
      "cf.note": "Author's note",
      "cf.how": "To save this collection, open Bar Map, go to Profile, Collections and choose “Open a file”.",
      "cf.bad": "This is not a collection file, or it is damaged. Ask the sender to send it again.",
      "cf.open": "Open a file", "cf.brand": "Bar Map",
    },
  });
  const t = I.t;
  const FORMAT = "bar-map-collection", KEY = "bar.import";

  const CSS = `*{box-sizing:border-box}body{margin:0;background:#120f0d;color:#f2e8da;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-variant-numeric:lining-nums}
main{max-width:760px;margin:0 auto;padding:28px 18px 48px}h1,h2{font-family:Georgia,"Times New Roman",serif;font-weight:500;line-height:1.15;margin:0;overflow-wrap:anywhere}
h1{font-size:34px}h2{font-size:26px}.muted{color:#a8988a;font-size:14px}.desc{white-space:pre-line}
article{margin-top:20px;padding:18px;background:#211a16;border:1px solid #3a2e27;border-radius:14px}
.top{display:flex;gap:16px;align-items:center}.top svg{width:72px;height:98px;flex:none}
ul{list-style:none;margin:14px 0;padding:0}li{display:flex;justify-content:space-between;gap:16px;padding:6px 0;border-bottom:1px solid #3a2e27}li b{font-weight:600;color:#e0a458;text-align:right}
p{margin:10px 0 0}.note{padding-left:12px;border-left:2px solid #7fb3a6;white-space:pre-line;overflow-wrap:anywhere}.note b{display:block;font-size:13px;color:#7fb3a6}
footer{margin-top:28px;padding-top:16px;border-top:1px solid #3a2e27}`;

  function article(c, note) {
    const own = c.version;
    const sub = [own ? c.tag : subtitle(c), B.tagText("strength", c.strength), c.strength === "безалкогольный" ? "" : term(c.base_spirit)].filter(Boolean).join(", ");
    const serve = [term(c.glass), term(c.ice), field(c, "garnish")].filter(v => v && v !== "—").join(", ");
    return `<article><div class="top">${B.glassSVG(c)}<div><h2>${esc(title(c))}</h2><div class="muted">${esc(sub)}</div></div></div>
<ul>${c.ingredients.map(i => `<li><span>${esc(rawName(i))}</span><b>${esc(B.fmtAmount(i))}</b></li>`).join("")}</ul>
<p>${esc(field(c, "instructions"))}</p><p class="muted">${esc(serve)}</p>
${own ? `<p class="muted">${esc(c.diff)}</p>` : ""}${own && own.note ? `<p class="note"><b>${esc(t("rc.note"))}</b>${esc(own.note)}</p>` : ""}
${note ? `<p class="note"><b>${esc(t("cf.note"))}</b>${esc(note)}</p>` : ""}</article>`;
  }

  function build(c) {
    const items = c.items.filter(id => byId[id]);
    const notes = c.notes ? Object.fromEntries(items.filter(id => A.note(id)).map(id => [id, A.note(id)])) : {};
    const name = A.listName(c), author = A.auth ? A.auth.login : "";
    const recipes = items.filter(id => byId[id].version).map(id => byId[id].version);
    const data = { format: FORMAT, v: 1, title: name, desc: c.desc || "", items, notes, recipes, author, updated: Math.floor(Date.now() / 1000) };
    // «<» внутри JSON экранируем, иначе название с «</script>» оборвало бы блок
    const json = JSON.stringify(data).replace(/</g, "\\u003c");
    return `<!doctype html>
<html lang="${L}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}</title><style>${CSS}</style></head><body><main>
<div class="muted">${esc(t("cf.brand"))}${author ? ", " + esc(author) : ""}</div><h1>${esc(name)}</h1>
${c.desc ? `<p class="desc">${esc(c.desc)}</p>` : ""}
${items.map(id => article(byId[id], notes[id])).join("\n")}
<footer class="muted">${esc(t("cf.how"))}</footer></main>
<script type="application/json" id="bar-collection">${json}</script>
</body></html>`;
  }

  /** Данные из файла или null. Разметку файла не показываем и скрипты не запускаем, берём только JSON. */
  function parse(text) {
    try {
      const el = new DOMParser().parseFromString(text, "text/html").getElementById("bar-collection");
      const d = JSON.parse(el.textContent);
      if (d.format !== FORMAT || !Array.isArray(d.items)) return null;
      const str = (v, n) => (typeof v === "string" ? B.cut(v, n) : "");
      const items = [...new Set(d.items.filter(x => typeof x === "string"))].slice(0, A.LIMITS.items);
      const notes = {};
      for (const id of items) { const s = str(Object(d.notes)[id], 500); if (s) notes[id] = s; }
      return { title: str(d.title, 80) || t("acc.untitled"), desc: str(d.desc, 500), author: str(d.author, 32),
               items, notes, recipes: (Array.isArray(d.recipes) ? d.recipes : []).map(R.clean).filter(Boolean), updated: d.updated > 0 && d.updated < 4102444800 ? d.updated : 0 };
    } catch (_) { return null; }
  }

  const fileName = s => (s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "") || "collection").slice(0, 60) + ".html";

  window.COLLFILE = {
    build, parse,
    send: c => window.APP.sendFile(fileName(A.listName(c)), "text/html", build(c)),
    /** Выбрать файл и открыть его на странице подборки. */
    pick() {
      window.APP.pickFile(".html,.htm,text/html", text => {
        const d = parse(text);
        if (!d) return alert(t("cf.bad"));
        try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch (_) { return alert(t("cf.bad")); }
        location.href = "share.html?file=1";
      });
    },
    /** Открытая подборка: выбранная вручную или присланная через системное «Поделиться». */
    async incoming(kind) {
      if (kind === "shared" && window.caches) {
        const box = await caches.open("bar-inbox"), r = await box.match("inbox");
        if (r) {
          await box.delete("inbox");
          const d = parse(await r.text());
          if (d) sessionStorage.setItem(KEY, JSON.stringify(d)); else sessionStorage.removeItem(KEY);
        }
      }
      try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (_) { return null; }
    },
  };
})();
