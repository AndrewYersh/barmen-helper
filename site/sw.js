/* Service worker: приложение целиком лежит в кэше и открывается без сети.
   VERSION и FILES пишет src/build_app.py, руками их не правим. Новая версия скачивается в фоне,
   а включается по кнопке «Обновить» (см. app.js), т.е старые и новые файлы не смешиваются. */
/* build:start */
const VERSION = "c08ba06799";
const FILES = [
  "builder.html",
  "cabinet.html",
  "css/style.css",
  "data/data.js",
  "diary.html",
  "favicon.svg",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "index.html",
  "js/account.js",
  "js/app.js",
  "js/builder.js",
  "js/cabinet.js",
  "js/collfile.js",
  "js/common.js",
  "js/diary.js",
  "js/drinks.js",
  "js/finder.js",
  "js/i18n.js",
  "js/mybar.js",
  "js/recipes.js",
  "js/search.js",
  "js/settings.js",
  "js/share.js",
  "js/shelf.js",
  "js/subs.js",
  "manifest.json",
  "mybar.html",
  "settings.html",
  "share.html",
  "substitutes.html"
];
/* build:end */
const CACHE = "bar-app-" + VERSION;
const FONTS = "bar-fonts";
const INBOX = "bar-inbox";                    // файл, присланный через системное «Поделиться»
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
const DEV = self.location.hostname === "localhost";   // при разработке сеть важнее кэша, иначе правок не видно

/** Шрифты приходят с чужого сервера: если он недоступен, обойдёмся системными. Ждём недолго, иначе приложение не установится. */
async function cacheFonts() {
  const page = await (await caches.open(CACHE)).match("index.html");
  const url = ((await page.text()).match(/https:\/\/fonts\.googleapis\.com\/css2[^"]+/) || [])[0];
  if (!url) return;
  const href = url.replace(/&amp;/g, "&");
  const cache = await caches.open(FONTS);
  if (await cache.match(href)) return;
  const signal = AbortSignal.timeout(10000);
  const css = await fetch(href, { mode: "cors", credentials: "omit", signal });
  if (!css.ok) return;
  const text = await css.clone().text();
  const files = [...text.matchAll(/\/\* (cyrillic|latin) \*\/[^}]*?url\((https:[^)]+)\)/g)].map(m => m[2]);
  await cache.addAll([...new Set(files)].map(f => new Request(f, { mode: "cors", credentials: "omit", signal })));
  await cache.put(href, css);
}

self.addEventListener("install", e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, { cache: "no-cache" })));
  await cacheFonts().catch(() => {});
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("bar-app-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener("message", e => { if (e.data === "update") self.skipWaiting(); });

async function receive(req) {
  let text = "";
  try {
    const f = (await req.formData()).get("file");
    if (f && f.size < 5e6) text = await f.text();
  } catch (_) { /* пустой файл покажем как нераспознанный */ }
  await (await caches.open(INBOX)).put("inbox", new Response(text));
  return Response.redirect("share.html?file=shared", 303);
}

async function fromFonts(req) {
  const hit = await caches.match(req.url, { cacheName: FONTS, ignoreVary: true });
  return hit || fetch(req);
}

async function fromApp(req, url) {
  const scope = new URL(self.registration.scope).pathname;
  const key = url.pathname === scope ? "index.html" : url.pathname;
  const cached = () => caches.match(key, { cacheName: CACHE, ignoreVary: true });
  if (DEV) {
    try { return await fetch(req); } catch (err) { const hit = await cached(); if (hit) return hit; throw err; }
  }
  return (await cached()) || fetch(req);
}

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  const scope = new URL(self.registration.scope).pathname;
  if (req.method === "POST" && url.origin === self.location.origin && url.pathname === scope + "share-target")
    return e.respondWith(receive(req));
  if (req.method !== "GET") return;
  if (FONT_HOSTS.includes(url.hostname)) return e.respondWith(fromFonts(req));
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(fromApp(req, url));
});
