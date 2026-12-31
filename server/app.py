"""Бэкенд «Барной карты»: аккаунты, синхронизация отметок и подборок, общие ссылки.

Сервер намеренно простой и дешёвый:
- всё состояние пользователя — один JSON-документ с номером версии (клиент шлёт его пачкой, не по клику);
- SQLite в одном файле, без внешних сервисов;
- регистрация и вход требуют proof-of-work: браузер ~секунду подбирает число, боту это дорого;
- лимиты запросов по IP и по аккаунту прямо в процессе (один процесс — один счётчик);
- мутирующие запросы требуют заголовок X-Bar: 1 (защита от CSRF без токенов).

Запуск для разработки (сервер сам раздаёт site/):
    python server/app.py            # http://localhost:8000
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from datetime import date
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent
DB_PATH = os.environ.get("BAR_DB", str(ROOT / "bar.sqlite3"))
SITE_DIR = os.environ.get("BAR_SITE_DIR", "")             # раздавать статику (для разработки)
POW_BITS = int(os.environ.get("BAR_POW_BITS", "18"))      # ~260 тыс. хешей ≈ 0.3–1 с в браузере
COOKIE_SECURE = os.environ.get("BAR_COOKIE_SECURE", "1") == "1"
TRUST_PROXY = os.environ.get("BAR_TRUST_PROXY", "0") == "1"  # брать IP из X-Forwarded-For (за Caddy)

SESSION_DAYS = 30
SESSION_TOUCH = 3600            # продлевать сессию не чаще раза в час — меньше записей в БД
MAX_SESSIONS = 20
MAX_STATE_BYTES = 512 * 1024   # основной объём дают заметки: до 1 КБ каждая
MAX_LOG = 2000                 # записей в дневнике
MAX_NOTES = 300
NOTE_LEN = 500
MAX_RECIPES = 100              # своих версий рецептов
MAX_ROWS = 20                  # ингредиентов в одной версии
MAX_BAR = 300                  # ингредиентов в «Моём баре»
MAX_BUY = 200                  # строк в списке покупок
FAILS_IP = 10                  # неудачных входов в один логин за 15 минут с одного адреса
FAILS_ALL = 100                # и со всех адресов вместе: выше, иначе посторонний легко закрывал бы вход владельцу
# всегда сверяем через fullmatch: «$» пропускает перевод строки в конце, а это второй логин, на вид неотличимый от чужого
LOGIN_RE = re.compile(r"[A-Za-z0-9_.\-]{3,32}")
ITEM_RE = re.compile(r"[a-z0-9_\-]{1,64}")
LOG_ID_RE = re.compile(r"d_[a-z0-9]{4,16}")
RECIPE_ID_RE = re.compile(r"r_[a-z0-9]{4,16}")
STRENGTHS = ("безалкогольный", "лёгкий", "средний", "крепкий")
LIST_ID_RE = re.compile(r"(fav|want|tried|[lc]_[a-z0-9]{4,16})")
BUILTIN = ("fav", "want", "tried")

# ---------------------------------------------------------------- база
_lock = threading.Lock()
_db = sqlite3.connect(DB_PATH, check_same_thread=False, isolation_level=None)
_db.row_factory = sqlite3.Row
_db.executescript("""
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, login TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pw TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL, last_seen INTEGER NOT NULL, expires INTEGER NOT NULL, ua TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS state (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  version INTEGER NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shares (
  slug TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  coll_id TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(user_id, coll_id));
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
""")


def q(sql: str, args=(), one=False):
    with _lock:
        cur = _db.execute(sql, args)
        rows = cur.fetchall()
    return (rows[0] if rows else None) if one else rows


def tx(fn):
    """Выполнить fn(conn) в транзакции под общим замком."""
    with _lock:
        _db.execute("BEGIN IMMEDIATE")
        try:
            res = fn(_db)
            _db.execute("COMMIT")
            return res
        except BaseException:
            _db.execute("ROLLBACK")
            raise


def _secret() -> bytes:
    row = q("SELECT v FROM meta WHERE k='secret'", one=True)
    if row:
        return bytes.fromhex(row["v"])
    s = secrets.token_bytes(32)
    q("INSERT OR IGNORE INTO meta(k, v) VALUES('secret', ?)", (s.hex(),))
    return bytes.fromhex(q("SELECT v FROM meta WHERE k='secret'", one=True)["v"])


SECRET = _secret()
now = lambda: int(time.time())  # noqa: E731

# ---------------------------------------------------------------- лимиты
_rl: dict[str, tuple[int, int]] = {}
_rl_lock = threading.Lock()
_rl_clean = [0]


def limit(key: str, n: int, per: int, spend: bool = True) -> None:
    """Фиксированное окно: не больше n событий за per секунд, иначе 429. Со spend=False только проверяем, не считая событие."""
    t = now()
    w = t // per
    with _rl_lock:
        if t - _rl_clean[0] > 300:                     # раз в 5 минут выбрасываем старые окна
            _rl_clean[0] = t
            stale = [k for k, (win, _) in _rl.items() if (win + 1) * int(k.split("|", 1)[0]) < t]
            for k in stale:
                _rl.pop(k, None)
        k = f"{per}|{key}"
        win, cnt = _rl.get(k, (w, 0))
        if win != w:
            win, cnt = w, 0
        if cnt >= n:
            raise HTTPException(429, "too_many_requests", headers={"Retry-After": str((w + 1) * per - t)})
        if spend:
            _rl[k] = (win, cnt + 1)


def client_ip(req: Request) -> str:
    ip = req.client.host if req.client else "?"
    if TRUST_PROXY and req.headers.get("x-forwarded-for"):
        ip = req.headers["x-forwarded-for"].split(",")[-1].strip()
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return ip[:64]
    if addr.version == 6:                                  # один абонент получает целую сеть /64, считаем её одним адресом
        return str(addr.ipv4_mapped or ipaddress.ip_network((addr, 64), strict=False))
    return ip


# ---------------------------------------------------------------- proof-of-work
_used_pow: dict[str, int] = {}
POW_TTL = 600


def _b36(n: int) -> str:
    s = ""
    while True:
        n, r = divmod(n, 36)
        s = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + s
        if not n:
            return s


def pow_challenge() -> str:
    body = f"{_b36(now())}.{secrets.token_hex(6)}"
    sig = hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()[:16]
    return f"{body}.{sig}"


def pow_check(c: str, nonce: str) -> bool:
    if not re.fullmatch(r"[0-9a-z]{1,10}\.[0-9a-f]{12}\.[0-9a-f]{16}", c or ""):
        return False
    ts36, rnd, sig = c.split(".")
    ts = int(ts36, 36)
    if not re.fullmatch(r"\d{1,12}", nonce or ""):
        return False
    good = hmac.new(SECRET, f"{ts36}.{rnd}".encode(), hashlib.sha256).hexdigest()[:16]
    if not hmac.compare_digest(good, sig) or not (now() - POW_TTL <= ts <= now() + 5):
        return False
    h = hashlib.sha256(f"{c}:{nonce}".encode()).digest()
    if int.from_bytes(h, "big") >> (256 - POW_BITS):
        return False
    with _rl_lock:
        t = now()
        for k in [k for k, exp in _used_pow.items() if exp < t]:
            del _used_pow[k]
        if c in _used_pow:                             # каждая задачка — один раз
            return False
        _used_pow[c] = t + POW_TTL
    return True


# ---------------------------------------------------------------- пароли (scrypt из стандартной библиотеки)
SCRYPT = dict(n=2 ** 14, r=8, p=1, dklen=32, maxmem=64 * 1024 * 1024)
_scrypt_slots = threading.BoundedSemaphore(3)           # один хеш занимает 16 МБ, а контейнеру отведено 256


def _scrypt(pw: str, salt: bytes) -> bytes:
    with _scrypt_slots:
        return hashlib.scrypt(pw.encode(), salt=salt, **SCRYPT)


def pw_valid(pw: str) -> bool:
    """Длина в пределах, и это настоящий текст: половинку суррогатной пары захешировать нельзя."""
    return 8 <= len(pw) <= 128 and not re.search(r"[\ud800-\udfff]", pw)


def pw_hash(pw: str) -> str:
    salt = secrets.token_bytes(16)
    h = _scrypt(pw, salt)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def pw_ok(pw: str, stored: str) -> bool:
    try:
        _, salt, h = stored.split("$")
        got = _scrypt(pw, base64.b64decode(salt))
        return hmac.compare_digest(got, base64.b64decode(h))
    except Exception:
        return False


_DUMMY = pw_hash("dummy-password")

# ---------------------------------------------------------------- сессии
# с префиксом __Host- браузер принимает cookie только по HTTPS и только от самого домена, т.е поддомен её не подменит
COOKIE = "__Host-bar_sid" if COOKIE_SECURE else "bar_sid"


def sid_of(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def set_session_cookie(resp: Response, token: str) -> None:
    resp.set_cookie(COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True,
                    secure=COOKIE_SECURE, samesite="lax", path="/")


def new_session(resp: Response, user_id: int, ua: str) -> None:
    token = secrets.token_urlsafe(32)
    t = now()

    def run(db):
        db.execute("INSERT INTO sessions(id, user_id, created, last_seen, expires, ua) VALUES(?,?,?,?,?,?)",
                   (sid_of(token), user_id, t, t, t + SESSION_DAYS * 86400, ua[:200]))
        db.execute("""DELETE FROM sessions WHERE user_id=? AND id NOT IN
                      (SELECT id FROM sessions WHERE user_id=? ORDER BY last_seen DESC LIMIT ?)""",
                   (user_id, user_id, MAX_SESSIONS))
        db.execute("DELETE FROM sessions WHERE expires < ?", (t,))
    tx(run)
    set_session_cookie(resp, token)


def current(req: Request, required=True):
    token = req.cookies.get(COOKIE)
    row = None
    if token:
        row = q("""SELECT s.id sid, s.last_seen, s.expires, u.id uid, u.login, u.created
                   FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id=?""", (sid_of(token),), one=True)
    if row and row["expires"] < now():
        q("DELETE FROM sessions WHERE id=?", (row["sid"],))
        row = None
    if not row:
        if required:
            raise HTTPException(401, "not_logged_in")
        return None
    t = now()
    if t - row["last_seen"] > SESSION_TOUCH:
        q("UPDATE sessions SET last_seen=?, expires=? WHERE id=?", (t, t + SESSION_DAYS * 86400, row["sid"]))
        req.state.renew = token                           # срок вырос и у cookie, её заново поставит guard
    return row


# ---------------------------------------------------------------- проверка документа состояния
def clean_state(data) -> dict:
    """Строгая проверка формы: только известные поля, ограничения на длину и количество."""
    def bad(msg="bad_state"):
        raise HTTPException(400, msg)

    if not isinstance(data, dict):
        bad()
    out = {"lists": [], "colls": []}
    seen = set()
    for kind, maxn in (("lists", 30), ("colls", 50)):
        arr = data.get(kind, [])
        if not isinstance(arr, list) or len(arr) > maxn:
            bad(f"too_many_{kind}")
        for it in arr:
            if not isinstance(it, dict):
                bad()
            lid = it.get("id")
            if not isinstance(lid, str) or not LIST_ID_RE.fullmatch(lid) or lid in seen:
                bad()
            if kind == "colls" and not lid.startswith("c_"):
                bad()
            if kind == "lists" and lid.startswith("c_"):
                bad()
            seen.add(lid)
            items = it.get("items", [])
            if not isinstance(items, list) or len(items) > 500:
                bad("too_many_items")
            items = list(dict.fromkeys(x for x in items if isinstance(x, str) and ITEM_RE.fullmatch(x)))
            o = {"id": lid, "items": items}
            if kind == "lists":
                if lid not in BUILTIN:
                    o["name"] = str(it.get("name", ""))[:40].strip() or "…"
            else:
                o["title"] = str(it.get("title", ""))[:80].strip() or "…"
                o["desc"] = str(it.get("desc", ""))[:500]
                ts = it.get("created", 0)
                o["created"] = ts if type(ts) is int and 0 <= ts < 10 ** 13 else 0
                if it.get("notes") is True:                 # показывать заметки автора по ссылке
                    o["notes"] = True
            out[kind].append(o)
    out.update(clean_diary(data, bad))
    out["recipes"] = clean_recipes(data.get("recipes", []), bad)
    out.update(clean_shelf(data, bad))
    return out


LATER = ("log", "rates", "notes", "recipes", "bar", "buy")     # поля, о которых старые версии сайта не знают


def is_day(v) -> bool:
    try:
        return isinstance(v, str) and len(v) == 10 and date.fromisoformat(v).isoformat() == v
    except ValueError:
        return False


def clean_diary(data: dict, bad) -> dict:
    """Дневник: записи о выпитом, оценки и заметки. Битое отбрасываем, на превышение лимита отвечаем ошибкой."""
    log, rates, notes = data.get("log", []), data.get("rates", {}), data.get("notes", {})
    if not isinstance(log, list) or not isinstance(rates, dict) or not isinstance(notes, dict):
        bad()
    if len(log) > MAX_LOG:
        bad("too_many_log")
    if len(rates) > MAX_LOG or len(notes) > MAX_NOTES:
        bad("too_many_notes")
    entries = {}
    for e in log:
        if not isinstance(e, dict):
            bad()
        eid, c, d = e.get("id"), e.get("c"), e.get("d")
        if (isinstance(eid, str) and LOG_ID_RE.fullmatch(eid) and eid not in entries
                and isinstance(c, str) and ITEM_RE.fullmatch(c) and is_day(d)):
            entries[eid] = {"id": eid, "c": c, "d": d}
    return {
        "log": list(entries.values()),
        "rates": {c: v for c, v in rates.items() if ITEM_RE.fullmatch(c) and type(v) is int and 1 <= v <= 5},
        "notes": {c: v[:NOTE_LEN] for c, v in notes.items() if ITEM_RE.fullmatch(c) and isinstance(v, str) and v.strip()},
    }


def clean_recipes(arr, bad) -> list:
    """Свои версии рецептов: состав построчно, приготовление и комментарий. Битое отбрасываем."""
    if not isinstance(arr, list):
        bad()
    if len(arr) > MAX_RECIPES:
        bad("too_many_recipes")

    def text(o, k, n):
        v = o.get(k)
        return v[:n].strip() if isinstance(v, str) else ""

    out = {}
    for r in arr:
        if not isinstance(r, dict):
            bad()
        rid, c, rows = r.get("id"), r.get("c"), r.get("ing")
        if not (isinstance(rid, str) and RECIPE_ID_RE.fullmatch(rid) and rid not in out
                and isinstance(c, str) and ITEM_RE.fullmatch(c) and isinstance(rows, list)):
            continue
        ing = []
        for x in rows[:MAX_ROWS]:
            if isinstance(x, dict) and text(x, "n", 60):
                ing.append({"n": text(x, "n", 60), "a": text(x, "a", 12), "u": text(x, "u", 20),
                            **({"o": True} if x.get("o") is True else {})})
        if not ing:
            continue
        ts = r.get("created", 0)
        out[rid] = {"id": rid, "c": c, "name": text(r, "name", 60) or "…", "s": r["s"] if r.get("s") in STRENGTHS else "",
                    "ing": ing, "how": text(r, "how", 1000), "note": text(r, "note", 500),
                    "created": ts if type(ts) is int and 0 <= ts < 10 ** 13 else 0}
    return list(out.values())


def clean_shelf(data: dict, bad) -> dict:
    """Бар (имена ингредиентов) и покупки (имя и коктейли, для которых оно нужно). Битое отбрасываем."""
    bar, buy = data.get("bar", []), data.get("buy", [])
    if not isinstance(bar, list) or not isinstance(buy, list):
        bad()
    if len(bar) > MAX_BAR:
        bad("too_many_bar")
    if len(buy) > MAX_BUY:
        bad("too_many_buy")

    def ok(n):
        return isinstance(n, str) and 0 < len(n) <= 60

    rows = {}
    for x in buy:
        if not isinstance(x, dict):
            bad()
        n, c = x.get("n"), x.get("c", [])
        if ok(n) and n not in rows and isinstance(c, list):
            rows[n] = {"n": n, "c": list(dict.fromkeys(i for i in c if isinstance(i, str) and ITEM_RE.fullmatch(i)))[:20]}
    return {"bar": list(dict.fromkeys(n for n in bar if ok(n))), "buy": list(rows.values())}


# ---------------------------------------------------------------- приложение
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(req: Request, call_next):
    if req.url.path.startswith("/api/"):
        ip = client_ip(req)
        try:
            limit("ip:" + ip, 120, 60)                       # общий потолок: 2 запроса в секунду
            if req.method not in ("GET", "HEAD"):
                if req.headers.get("x-bar") != "1":
                    raise HTTPException(403, "missing_header")
                if "transfer-encoding" in req.headers:           # размер не объявлен, а читать неизвестно сколько мы не готовы
                    raise HTTPException(411, "length_required")
                if int(req.headers.get("content-length") or 0) > MAX_STATE_BYTES + 4096:
                    raise HTTPException(413, "too_large")
        except HTTPException as e:
            return JSONResponse({"error": e.detail}, e.status_code, headers=e.headers)
    req.state.renew = None
    resp = await call_next(req)
    if req.state.renew and "set-cookie" not in resp.headers:
        set_session_cookie(resp, req.state.renew)
    if "cache-control" not in resp.headers:   # API не кэшируем, статику — только со сверкой ETag
        resp.headers["Cache-Control"] = "no-store" if req.url.path.startswith("/api/") else "no-cache"
    return resp


@app.exception_handler(HTTPException)
async def http_err(_req: Request, e: HTTPException):
    return JSONResponse({"error": e.detail}, e.status_code, headers=e.headers)


@app.exception_handler(RequestValidationError)
async def invalid(_req: Request, _e: RequestValidationError):
    """Стандартный ответ повторяет присланное (вместе с паролем) и сам падает на NaN, поэтому отвечаем одним кодом."""
    return JSONResponse({"error": "bad_request"}, 422)


class PowIn(BaseModel):
    c: str
    n: str


class AuthIn(BaseModel):
    login: str
    password: str
    pow: PowIn


class StateIn(BaseModel):
    base: int
    data: dict


class ShareIn(BaseModel):
    coll: str


class PasswordIn(BaseModel):
    old: str
    new: str


@app.get("/api/ping")
def ping(resp: Response):
    """Жив ли сервер. Приложение может быть открыто с другого адреса, поэтому разрешаем читать ответ всем."""
    resp.headers["Access-Control-Allow-Origin"] = "*"
    return {"ok": True}


@app.get("/api/pow")
def get_pow(req: Request):
    limit("pow:" + client_ip(req), 20, 60)
    return {"c": pow_challenge(), "bits": POW_BITS}


def _me(row, req: Request):
    cur_sid = row["sid"]
    sessions = q("SELECT id, created, last_seen, ua FROM sessions WHERE user_id=? AND expires>=? ORDER BY last_seen DESC",
                 (row["uid"], now()))
    return {
        "login": row["login"], "created": row["created"],
        "sessions": [{"id": s["id"][:16], "current": s["id"] == cur_sid, "created": s["created"],
                      "last_seen": s["last_seen"], "ua": s["ua"]} for s in sessions],
    }


@app.post("/api/register")
def register(body: AuthIn, req: Request, resp: Response):
    ip = client_ip(req)
    limit("auth:" + ip, 10, 60)
    limit("reg:" + ip, 5, 3600, spend=False)              # считаем только созданные аккаунты, а не опечатки в форме
    if not LOGIN_RE.fullmatch(body.login):
        raise HTTPException(400, "bad_login")
    if not pw_valid(body.password):
        raise HTTPException(400, "bad_password")
    if not pow_check(body.pow.c, body.pow.n):
        raise HTTPException(400, "bad_pow")
    h = pw_hash(body.password)
    try:
        uid = tx(lambda db: db.execute("INSERT INTO users(login, pw, created) VALUES(?,?,?)",
                                       (body.login, h, now())).lastrowid)
    except sqlite3.IntegrityError:
        raise HTTPException(409, "login_taken")
    try:
        limit("reg:" + ip, 5, 3600)
    except HTTPException:                                 # предел заняла одновременная регистрация, а этот аккаунт уже создан
        pass
    new_session(resp, uid, req.headers.get("user-agent", ""))
    return {"login": body.login, "created": now()}


@app.post("/api/login")
def login(body: AuthIn, req: Request, resp: Response):
    ip = client_ip(req)
    limit("auth:" + ip, 10, 60)
    if not pow_check(body.pow.c, body.pow.n):
        raise HTTPException(400, "bad_pow")
    if not LOGIN_RE.fullmatch(body.login):                # такого логина быть не может, до базы не доводим
        raise HTTPException(401, "bad_credentials")
    who = "fail:" + body.login.lower()[:32]
    fails = ((f"{who}|{ip}", FAILS_IP), (who, FAILS_ALL))
    with _rl_lock:
        w = now() // 900
        tired = any(_rl.get(f"900|{k}", (w, 0))[0] == w and _rl.get(f"900|{k}", (w, 0))[1] >= n for k, n in fails)
    if tired:
        raise HTTPException(429, "too_many_attempts", headers={"Retry-After": "900"})
    row = q("SELECT id, login, pw, created FROM users WHERE login=?", (body.login,), one=True)
    if not row or not pw_ok(body.password, row["pw"] if row else _DUMMY):
        if not row:
            pw_ok(body.password, _DUMMY)                  # одинаковое время ответа
        for k, n in fails:
            try:
                limit(k, n, 900)
            except HTTPException:
                pass
        raise HTTPException(401, "bad_credentials")
    new_session(resp, row["id"], req.headers.get("user-agent", ""))
    return {"login": row["login"], "created": row["created"]}


@app.post("/api/logout")
def logout(req: Request, resp: Response):
    token = req.cookies.get(COOKIE)
    if token:
        q("DELETE FROM sessions WHERE id=?", (sid_of(token),))
    resp.delete_cookie(COOKIE, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
    return {"ok": True}


@app.get("/api/me")
def me(req: Request):
    return _me(current(req), req)


@app.delete("/api/sessions/{sid}")
def end_session(sid: str, req: Request):
    row = current(req)
    if not re.fullmatch(r"[0-9a-f]{16}", sid):
        raise HTTPException(400, "bad_id")
    q("DELETE FROM sessions WHERE user_id=? AND substr(id, 1, 16)=? AND id<>?", (row["uid"], sid, row["sid"]))
    return _me(row, req)


@app.post("/api/sessions/end-others")
def end_others(req: Request):
    row = current(req)
    q("DELETE FROM sessions WHERE user_id=? AND id<>?", (row["uid"], row["sid"]))
    return _me(row, req)


@app.post("/api/password")
def change_password(body: PasswordIn, req: Request):
    """Смена пароля: нужен текущий пароль. Остальные сессии завершаются — если пароль утёк, вор выйдет."""
    row = current(req)
    limit("pw:" + str(row["uid"]), 5, 900)               # scrypt дорогой — не больше 5 попыток за 15 минут
    if not pw_valid(body.new):
        raise HTTPException(400, "bad_password")
    user = q("SELECT pw FROM users WHERE id=?", (row["uid"],), one=True)
    if not pw_ok(body.old, user["pw"]):
        raise HTTPException(403, "bad_old_password")
    h = pw_hash(body.new)

    def run(db):
        db.execute("UPDATE users SET pw=? WHERE id=?", (h, row["uid"]))
        db.execute("DELETE FROM sessions WHERE user_id=? AND id<>?", (row["uid"], row["sid"]))
    tx(run)
    return _me(row, req)


def _shares(uid: int) -> dict:
    return {r["coll_id"]: r["slug"] for r in q("SELECT slug, coll_id FROM shares WHERE user_id=?", (uid,))}


@app.get("/api/state")
def get_state(req: Request):
    row = current(req)
    limit("get:" + str(row["uid"]), 30, 60)
    st = q("SELECT version, data FROM state WHERE user_id=?", (row["uid"],), one=True)
    return {"version": st["version"] if st else 0,
            "data": json.loads(st["data"]) if st else {"lists": [], "colls": []},
            "shares": _shares(row["uid"])}


@app.put("/api/state")
def put_state(body: StateIn, req: Request):
    row = current(req)
    limit("put:" + str(row["uid"]), 30, 60)
    data = clean_state(body.data)
    try:
        json.dumps(data, ensure_ascii=False).encode()
    except UnicodeEncodeError:                              # половинка суррогатной пары: текстом это не является
        raise HTTPException(400, "bad_state")
    uid = row["uid"]

    def run(db):
        st = db.execute("SELECT version, data FROM state WHERE user_id=?", (uid,)).fetchone()
        ver = st["version"] if st else 0
        if body.base != ver:                                # кто-то успел раньше — отдаём свежую версию
            return None, ver, json.loads(st["data"]) if st else {"lists": [], "colls": []}
        if st:                                              # вкладка со старым кодом о новых полях не знает, поэтому не стираем их
            old = json.loads(st["data"])
            data.update({k: old[k] for k in LATER if k not in body.data and k in old})
        # когда подборку меняли в последний раз: это показываем по ссылке, а не время любой активности автора
        was = {c["id"]: c for c in json.loads(st["data"])["colls"]} if st else {}
        for c in data["colls"]:
            prev = dict(was.get(c["id"], {}))
            stamp = prev.pop("updated", None)
            c["updated"] = stamp if stamp and prev == c else now()
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        if len(raw.encode()) > MAX_STATE_BYTES:
            raise HTTPException(413, "too_large")
        db.execute("INSERT INTO state(user_id, version, data, updated) VALUES(?,?,?,?) "
                   "ON CONFLICT(user_id) DO UPDATE SET version=excluded.version, data=excluded.data, updated=excluded.updated",
                   (uid, ver + 1, raw, now()))
        ids = [c["id"] for c in data["colls"]]              # удалённые подборки — закрываем их ссылки
        # пустой список SQLite понимает правильно (NOT IN () истинно), а с NULL условие не выполнилось бы ни разу
        db.execute(f"DELETE FROM shares WHERE user_id=? AND coll_id NOT IN ({','.join('?' * len(ids))})",
                   (uid, *ids))
        return True, ver + 1, None

    ok, ver, cur = tx(run)
    if not ok:
        return JSONResponse({"error": "conflict", "version": ver, "data": cur, "shares": _shares(uid)}, 409)
    return {"version": ver, "shares": _shares(uid)}


@app.post("/api/share")
def share(body: ShareIn, req: Request):
    row = current(req)
    limit("share:" + str(row["uid"]), 20, 3600)
    st = q("SELECT data FROM state WHERE user_id=?", (row["uid"],), one=True)
    colls = json.loads(st["data"])["colls"] if st else []
    if not any(c["id"] == body.coll for c in colls):
        raise HTTPException(404, "no_collection")      # сначала подборка должна доехать до сервера
    old = q("SELECT slug FROM shares WHERE user_id=? AND coll_id=?", (row["uid"], body.coll), one=True)
    if old:
        return {"slug": old["slug"], "shares": _shares(row["uid"])}
    # два одновременных нажатия: ссылку создаёт первое, второе её и получает
    q("INSERT OR IGNORE INTO shares(slug, user_id, coll_id, created) VALUES(?,?,?,?)",
      (secrets.token_urlsafe(9), row["uid"], body.coll, now()))
    slug = q("SELECT slug FROM shares WHERE user_id=? AND coll_id=?", (row["uid"], body.coll), one=True)["slug"]
    return {"slug": slug, "shares": _shares(row["uid"])}


@app.delete("/api/share/{slug}")
def unshare(slug: str, req: Request):
    row = current(req)
    q("DELETE FROM shares WHERE slug=? AND user_id=?", (slug, row["uid"]))
    return {"shares": _shares(row["uid"])}


@app.get("/api/share/{slug}")
def get_share(slug: str, resp: Response):
    if not re.fullmatch(r"[A-Za-z0-9_\-]{8,20}", slug):
        raise HTTPException(404, "not_found")
    row = q("""SELECT s.coll_id, s.created, u.login, st.data FROM shares s
               JOIN users u ON u.id = s.user_id LEFT JOIN state st ON st.user_id = s.user_id
               WHERE s.slug=?""", (slug,), one=True)
    coll, notes, recipes = None, {}, []
    if row and row["data"]:
        data = json.loads(row["data"])
        notes, recipes = data.get("notes", {}), data.get("recipes", [])
        coll = next((c for c in data["colls"] if c["id"] == row["coll_id"]), None)
    if not coll:
        raise HTTPException(404, "not_found")
    resp.headers["Cache-Control"] = "public, max-age=30"   # повторные открытия — из кэша
    # журнал и оценки не отдаём никогда, заметки отдаём с разрешения автора и только к коктейлям подборки
    shown = {c: notes[c] for c in coll["items"] if c in notes} if coll.get("notes") else {}
    recipes = [r for r in recipes if r["id"] in coll["items"]]     # версии рецептов автор кладёт в подборку сам, но только их и отдаём
    return {"title": coll["title"], "desc": coll["desc"], "items": coll["items"], "notes": shown, "recipes": recipes,
            "author": row["login"], "updated": coll.get("updated", row["created"])}


if SITE_DIR:
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=SITE_DIR, html=True), name="site")


if __name__ == "__main__":
    import uvicorn
    os.environ.setdefault("BAR_SITE_DIR", str(ROOT.parent / "site"))
    os.environ.setdefault("BAR_COOKIE_SECURE", "0")
    uvicorn.run("app:app", app_dir=str(ROOT), host="127.0.0.1", port=int(os.environ.get("PORT", "8000")))
