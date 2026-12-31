"""Тесты бэкенда: python -m pytest server -q"""
import hashlib
import importlib
import os
import re
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

H = {"X-Bar": "1"}


@pytest.fixture()
def client():
    d = tempfile.mkdtemp()
    os.environ.update(BAR_DB=os.path.join(d, "t.sqlite3"), BAR_POW_BITS="6", BAR_COOKIE_SECURE="0", BAR_SITE_DIR="")
    sys.path.insert(0, os.path.dirname(__file__))
    import app as mod
    mod = importlib.reload(mod)
    with TestClient(mod.app) as c:
        c.mod = mod
        yield c


def solve(c):
    p = c.get("/api/pow").json()
    n = 0
    while int.from_bytes(hashlib.sha256(f"{p['c']}:{n}".encode()).digest(), "big") >> (256 - p["bits"]):
        n += 1
    return {"c": p["c"], "n": str(n)}


def reg(c, login="andrew", pw="secret123"):
    return c.post("/api/register", json={"login": login, "password": pw, "pow": solve(c)}, headers=H)


def test_register_login_logout(client):
    assert reg(client).status_code == 200
    assert client.get("/api/me").json()["login"] == "andrew"
    assert reg(client, "ANDREW").status_code == 409                     # логин без учёта регистра
    client.post("/api/logout", headers=H)
    assert client.get("/api/me").status_code == 401
    bad = client.post("/api/login", json={"login": "andrew", "password": "nope", "pow": solve(client)}, headers=H)
    assert bad.status_code == 401
    ok = client.post("/api/login", json={"login": "andrew", "password": "secret123", "pow": solve(client)}, headers=H)
    assert ok.status_code == 200 and client.get("/api/me").status_code == 200


def test_pow_required_and_single_use(client):
    p = solve(client)
    r = client.post("/api/register", json={"login": "a1b", "password": "secret123", "pow": {"c": p["c"], "n": "x"}}, headers=H)
    assert r.json()["error"] == "bad_pow"
    assert client.post("/api/register", json={"login": "a1b", "password": "secret123", "pow": p}, headers=H).status_code == 200
    r = client.post("/api/register", json={"login": "a2b", "password": "secret123", "pow": p}, headers=H)
    assert r.json()["error"] == "bad_pow"


def test_csrf_header_required(client):
    r = client.post("/api/register", json={"login": "x", "password": "y", "pow": {"c": "", "n": ""}})
    assert r.status_code == 403


def test_state_versioning_and_conflict(client):
    reg(client)
    s = client.get("/api/state").json()
    assert s["version"] == 0
    data = {"lists": [{"id": "fav", "items": ["negroni", "negroni", "BAD ID"]}],
            "colls": [{"id": "c_abcd", "title": "Летние", "desc": "", "items": ["mojito"], "created": 1}]}
    r = client.put("/api/state", json={"base": 0, "data": data}, headers=H)
    assert r.json()["version"] == 1
    r = client.put("/api/state", json={"base": 0, "data": data}, headers=H)
    assert r.status_code == 409 and r.json()["version"] == 1
    got = client.get("/api/state").json()["data"]
    assert got["lists"][0]["items"] == ["negroni"]                      # дубли и мусор отброшены


def test_state_limits(client):
    reg(client)
    data = {"lists": [{"id": f"l_{i:04d}", "name": "x", "items": []} for i in range(31)], "colls": []}
    assert client.put("/api/state", json={"base": 0, "data": data}, headers=H).status_code == 400
    data = {"lists": [], "colls": [{"id": "fav", "title": "x"}]}
    assert client.put("/api/state", json={"base": 0, "data": data}, headers=H).status_code == 400


def test_share_flow(client):
    reg(client)
    data = {"lists": [], "colls": [{"id": "c_abcd", "title": "Летние", "desc": "<b>hi</b>", "items": ["mojito"]}]}
    client.put("/api/state", json={"base": 0, "data": data}, headers=H)
    slug = client.post("/api/share", json={"coll": "c_abcd"}, headers=H).json()["slug"]
    assert client.post("/api/share", json={"coll": "c_abcd"}, headers=H).json()["slug"] == slug   # одна ссылка
    other = TestClient(client.app)
    pub = other.get(f"/api/share/{slug}")
    assert pub.status_code == 200 and pub.json()["items"] == ["mojito"] and pub.json()["author"] == "andrew"
    assert "public" in pub.headers["cache-control"]
    client.delete(f"/api/share/{slug}", headers=H)
    assert other.get(f"/api/share/{slug}").status_code == 404
    # удалённая подборка закрывает ссылку
    slug = client.post("/api/share", json={"coll": "c_abcd"}, headers=H).json()["slug"]
    client.put("/api/state", json={"base": 1, "data": {"lists": [], "colls": []}}, headers=H)
    assert other.get(f"/api/share/{slug}").status_code == 404


def test_deleting_last_collection_closes_link(client):
    reg(client)
    coll = {"id": "c_abcd", "title": "Летние", "desc": "", "items": ["mojito"], "created": 1}
    put = lambda base, colls: client.put("/api/state", json={"base": base, "data": {"lists": [], "colls": colls}}, headers=H)  # noqa: E731
    put(0, [coll])
    slug = client.post("/api/share", json={"coll": "c_abcd"}, headers=H).json()["slug"]
    assert put(1, []).json()["shares"] == {}
    put(2, [coll])                                                      # та же подборка вернулась из резервной копии
    assert client.get("/api/share/" + slug).status_code == 404          # но старая ссылка сама не открывается


def test_too_large_document_keeps_saved_state(client):
    reg(client)
    lists = [{"id": "want", "items": ["mojito"]}]
    assert client.put("/api/state", json={"base": 0, "data": {"lists": lists, "colls": []}}, headers=H).status_code == 200
    rows = [{"n": "Джин", "a": "1", "u": "мл"}]
    big = {"lists": [], "colls": [], "notes": {f"c{i}": "Ж" * 500 for i in range(300)},
           "recipes": [{"id": f"r_big{i:03}", "c": "negroni", "name": "V", "ing": rows, "how": "Ж" * 1000, "note": "Ж" * 500}
                       for i in range(100)]}
    r = client.put("/api/state", json={"base": 1, "data": big}, headers=H)
    assert r.status_code == 413 and r.json()["error"] == "too_large"    # по этому коду сайт понимает, что изменения не сохранены
    got = client.get("/api/state").json()
    assert got["version"] == 1 and "mojito" in str(got["data"]["lists"])
    ok = client.put("/api/state", json={"base": 1, "data": {**big, "recipes": []}}, headers=H)
    assert ok.json()["version"] == 2                                    # после сокращения документ принимается


def test_ended_session_cannot_write(client):
    reg(client)
    old = client.cookies.get("bar_sid")
    client.cookies.clear()
    client.post("/api/login", json={"login": "andrew", "password": "secret123", "pow": solve(client)}, headers=H)
    client.post("/api/sessions/end-others", headers=H)
    new = client.cookies.get("bar_sid")
    client.cookies.clear()
    client.cookies.set("bar_sid", old)
    r = client.put("/api/state", json={"base": 0, "data": {"lists": [], "colls": []}}, headers=H)
    assert r.status_code == 401                                         # сайт оставит очередь до нового входа
    client.cookies.clear()
    client.cookies.set("bar_sid", new)
    assert client.get("/api/state").json()["version"] == 0


def test_diary_cleaning_and_limits(client):
    reg(client)
    data = {"lists": [], "colls": [],
            "log": [{"id": "d_aaaa", "c": "negroni", "d": "2026-12-20"}, {"id": "d_aaaa", "c": "mojito", "d": "2026-12-20"},
                    {"id": "d_bbbb", "c": "mojito", "d": "2026-02-30"}, {"id": "x", "c": "mojito", "d": "2026-12-20"}],
            "rates": {"negroni": 5, "mojito": 6, "daiquiri": True},
            "notes": {"negroni": "ж" * 600, "mojito": "  ", "BAD ID": "x"}}
    assert client.put("/api/state", json={"base": 0, "data": data}, headers=H).status_code == 200
    got = client.get("/api/state").json()["data"]
    assert got["log"] == [{"id": "d_aaaa", "c": "negroni", "d": "2026-12-20"}]
    assert got["rates"] == {"negroni": 5}
    assert got["notes"] == {"negroni": "ж" * 500}
    data["log"] = [{"id": f"d_{i:05d}", "c": "negroni", "d": "2026-12-20"} for i in range(2001)]
    assert client.put("/api/state", json={"base": 1, "data": data}, headers=H).status_code == 400
    data["log"], data["notes"] = [], {f"c{i}": "x" for i in range(301)}
    assert client.put("/api/state", json={"base": 1, "data": data}, headers=H).status_code == 400


def test_old_client_keeps_diary(client):
    reg(client)
    data = {"lists": [], "colls": [], "log": [{"id": "d_aaaa", "c": "negroni", "d": "2026-12-20"}],
            "rates": {"negroni": 4}, "notes": {"negroni": "горький"}}
    client.put("/api/state", json={"base": 0, "data": data}, headers=H)
    client.put("/api/state", json={"base": 1, "data": {"lists": [], "colls": []}}, headers=H)
    got = client.get("/api/state").json()["data"]
    assert got["log"] == data["log"] and got["rates"] == data["rates"] and got["notes"] == data["notes"]
    client.put("/api/state", json={"base": 2, "data": {**data, "log": [], "notes": {}}}, headers=H)
    got = client.get("/api/state").json()["data"]
    assert got["log"] == [] and got["notes"] == {}                      # явно пустые поля означают удаление


def test_share_notes_only_when_allowed(client):
    reg(client)
    coll = {"id": "c_abcd", "title": "Летние", "desc": "", "items": ["mojito", "daiquiri"]}
    data = {"lists": [], "colls": [coll], "log": [{"id": "d_aaaa", "c": "mojito", "d": "2026-12-20"}],
            "rates": {"mojito": 5}, "notes": {"mojito": "больше мяты", "negroni": "личное"}}
    client.put("/api/state", json={"base": 0, "data": data}, headers=H)
    slug = client.post("/api/share", json={"coll": "c_abcd"}, headers=H).json()["slug"]
    other = TestClient(client.app)
    assert other.get(f"/api/share/{slug}").json()["notes"] == {}        # по умолчанию заметки скрыты
    coll["notes"] = True
    client.put("/api/state", json={"base": 1, "data": data}, headers=H)
    pub = other.get(f"/api/share/{slug}").json()
    assert pub["notes"] == {"mojito": "больше мяты"}                    # заметка вне подборки не утекает
    assert set(pub) == {"title", "desc", "items", "notes", "recipes", "author", "updated"}
    coll["notes"] = False
    client.put("/api/state", json={"base": 2, "data": data}, headers=H)
    assert other.get(f"/api/share/{slug}").json()["notes"] == {}


def recipe(rid="r_aaaa", **kw):
    return {"id": rid, "c": "negroni", "name": "С мескалем", "s": "крепкий", "ing": [{"n": "Мескаль", "a": "30", "u": "мл"}],
            "how": "", "note": "дымный", "created": 5, **kw}


def test_drinks_in_diary(client):
    reg(client)
    beer = "drink-beer-light"
    data = {"lists": [], "colls": [], "log": [{"id": "d_aaaa", "c": beer, "d": "2026-12-20"}],
            "rates": {beer: 4}, "notes": {beer: "холодное"}}
    assert client.put("/api/state", json={"base": 0, "data": data}, headers=H).status_code == 200
    got = client.get("/api/state").json()["data"]
    assert (got["log"], got["rates"], got["notes"]) == (data["log"], data["rates"], data["notes"])


def test_recipes_cleaning_and_limits(client):
    reg(client)
    rows = [{"n": "ж" * 80, "a": 30, "u": "мл", "x": 1}, {"n": " "}, "мусор", {"n": "Соль", "a": "1", "u": "щепотка", "o": True}]
    data = {"lists": [], "colls": [], "recipes": [
        recipe(), recipe(), recipe("bad"), recipe("r_bbbb", c="BAD ID"), recipe("r_cccc", ing=[]),
        recipe("r_dddd", ing=rows, s=["крепкий"], how="я" * 2000, name="", created=True, extra="x")]}
    assert client.put("/api/state", json={"base": 0, "data": data}, headers=H).status_code == 200
    got = client.get("/api/state").json()["data"]["recipes"]
    assert [r["id"] for r in got] == ["r_aaaa", "r_dddd"] and got[0] == recipe()
    assert got[1] == {"id": "r_dddd", "c": "negroni", "name": "…", "s": "", "how": "я" * 1000, "note": "дымный", "created": 0,
                      "ing": [{"n": "ж" * 60, "a": "", "u": "мл"}, {"n": "Соль", "a": "1", "u": "щепотка", "o": True}]}
    data["recipes"] = [recipe(f"r_{i:05d}") for i in range(101)]
    r = client.put("/api/state", json={"base": 1, "data": data}, headers=H)
    assert r.status_code == 400 and r.json()["error"] == "too_many_recipes"


def test_old_client_keeps_recipes(client):
    reg(client)
    client.put("/api/state", json={"base": 0, "data": {"lists": [], "colls": [], "recipes": [recipe()]}}, headers=H)
    client.put("/api/state", json={"base": 1, "data": {"lists": [], "colls": []}}, headers=H)
    assert client.get("/api/state").json()["data"]["recipes"] == [recipe()]
    client.put("/api/state", json={"base": 2, "data": {"lists": [], "colls": [], "recipes": []}}, headers=H)
    assert client.get("/api/state").json()["data"]["recipes"] == []


def test_shelf_cleaning_and_limits(client):
    reg(client)
    data = {"lists": [], "colls": [], "bar": ["Джин", "Джин", "", 5, "ж" * 61],
            "buy": [{"n": "Кампари", "c": ["negroni", "negroni", "BAD ID", 1], "x": 1}, {"n": "Кампари", "c": []}, {"n": "", "c": []}, {"n": "Мята"}]}
    assert client.put("/api/state", json={"base": 0, "data": data}, headers=H).status_code == 200
    got = client.get("/api/state").json()["data"]
    assert got["bar"] == ["Джин"]
    assert got["buy"] == [{"n": "Кампари", "c": ["negroni"]}, {"n": "Мята", "c": []}]
    for bad, err in (({"bar": [f"и{i}" for i in range(301)]}, "too_many_bar"), ({"buy": [{"n": f"и{i}", "c": []} for i in range(201)]}, "too_many_buy"),
                     ({"bar": {}}, "bad_state"), ({"buy": ["Мята"]}, "bad_state")):
        r = client.put("/api/state", json={"base": 1, "data": {"lists": [], "colls": [], **bad}}, headers=H)
        assert r.status_code == 400 and r.json()["error"] == err


def test_old_client_keeps_shelf(client):
    reg(client)
    shelf = {"bar": ["Джин"], "buy": [{"n": "Мята", "c": ["mojito"]}]}
    client.put("/api/state", json={"base": 0, "data": {"lists": [], "colls": [], **shelf}}, headers=H)
    client.put("/api/state", json={"base": 1, "data": {"lists": [], "colls": []}}, headers=H)
    got = client.get("/api/state").json()["data"]
    assert {k: got[k] for k in shelf} == shelf
    client.put("/api/state", json={"base": 2, "data": {"lists": [], "colls": [], "bar": [], "buy": []}}, headers=H)
    got = client.get("/api/state").json()["data"]
    assert got["bar"] == [] and got["buy"] == []


def test_share_only_recipes_from_collection(client):
    reg(client)
    data = {"lists": [], "colls": [{"id": "c_abcd", "title": "Летние", "desc": "", "items": ["mojito", "r_aaaa"]}],
            "recipes": [recipe(), recipe("r_bbbb", name="Личная")]}
    client.put("/api/state", json={"base": 0, "data": data}, headers=H)
    slug = client.post("/api/share", json={"coll": "c_abcd"}, headers=H).json()["slug"]
    pub = TestClient(client.app).get(f"/api/share/{slug}").json()
    assert pub["items"] == ["mojito", "r_aaaa"] and pub["recipes"] == [recipe()]


def test_sessions(client):
    reg(client)
    other = TestClient(client.app)
    other.post("/api/login", json={"login": "andrew", "password": "secret123", "pow": solve(other)}, headers=H)
    me = client.get("/api/me").json()
    assert len(me["sessions"]) == 2 and sum(s["current"] for s in me["sessions"]) == 1
    client.post("/api/sessions/end-others", headers=H)
    assert other.get("/api/me").status_code == 401
    assert client.get("/api/me").status_code == 200


def test_change_password(client):
    reg(client)
    other = TestClient(client.app)
    other.post("/api/login", json={"login": "andrew", "password": "secret123", "pow": solve(other)}, headers=H)
    r = client.post("/api/password", json={"old": "nope-nope", "new": "newsecret1"}, headers=H)
    assert r.status_code == 403 and r.json()["error"] == "bad_old_password"
    r = client.post("/api/password", json={"old": "secret123", "new": "short"}, headers=H)
    assert r.json()["error"] == "bad_password"
    r = client.post("/api/password", json={"old": "secret123", "new": "newsecret1"}, headers=H)
    assert r.status_code == 200 and len(r.json()["sessions"]) == 1
    assert other.get("/api/me").status_code == 401                       # другие сессии завершены
    client.post("/api/logout", headers=H)
    bad = client.post("/api/login", json={"login": "andrew", "password": "secret123", "pow": solve(client)}, headers=H)
    ok = client.post("/api/login", json={"login": "andrew", "password": "newsecret1", "pow": solve(client)}, headers=H)
    assert bad.status_code == 401 and ok.status_code == 200


def test_rate_limit(client):
    codes = [client.get("/api/pow").status_code for _ in range(25)]
    assert 429 in codes


def test_only_created_accounts_count_towards_registration_limit(client, monkeypatch):
    t0 = 1_800_000_000                                                   # начало часа, чтобы окно не сменилось посреди теста
    clock = [t0]
    monkeypatch.setattr(client.mod, "now", lambda: clock[0])
    def go(login, pw="secret123"):
        clock[0] += 10                                                   # не упираемся в предел попыток в минуту
        return reg(client, login, pw)
    assert go("user0").status_code == 200
    assert [go("user0").status_code for _ in range(4)] == [409] * 4      # занятый логин и короткий пароль предел не тратят
    assert [go("short", "123").status_code for _ in range(3)] == [400] * 3
    assert [go(f"user{i}").status_code for i in range(1, 5)] == [200] * 4
    last = go("user5")
    assert last.status_code == 429 and 60 < int(last.headers["retry-after"]) <= 3600


def test_activity_prolongs_session_cookie(client, monkeypatch):
    reg(client)
    assert "set-cookie" not in client.get("/api/state").headers          # только что вошли, продлевать рано
    t0, day = client.mod.now(), 86400
    old = client.cookies["bar_sid"]
    monkeypatch.setattr(client.mod, "now", lambda: t0 + 29 * day)
    r = client.get("/api/state")
    assert f"bar_sid={old};" in r.headers["set-cookie"] and f"Max-Age={30 * day}" in r.headers["set-cookie"]
    assert "HttpOnly" in r.headers["set-cookie"]
    assert "set-cookie" not in client.get("/api/state").headers          # второй раз за час не нужно
    monkeypatch.setattr(client.mod, "now", lambda: t0 + 45 * day)        # первоначальный срок давно прошёл
    r = client.put("/api/state", json={"base": 7, "data": {"lists": [], "colls": []}}, headers=H)
    assert r.status_code == 409 and "set-cookie" in r.headers            # и при ответе с ошибкой тоже
    gone = client.post("/api/logout", headers=H).headers.get_list("set-cookie")
    assert len(gone) == 1 and "Max-Age=0" in gone[0]


def test_ping_from_other_origin(client):
    r = client.get("/api/ping", headers={"Origin": "https://example.github.io"})
    assert r.json() == {"ok": True}
    assert r.headers["access-control-allow-origin"] == "*" and r.headers["cache-control"] == "no-store"
    assert "access-control-allow-origin" not in client.get("/api/pow").headers     # остальное API другим сайтам закрыто


# ---------------------------------------------------------------- безопасность
SITE = Path(__file__).resolve().parent.parent / "site"


def login(c, name="andrew", pw="secret123", ip=None):
    h = {**H, **({"X-Forwarded-For": ip} if ip else {})}
    return c.post("/api/login", json={"login": name, "password": pw, "pow": solve(c)}, headers=h).status_code


def test_sql_injection_is_plain_text(client):
    reg(client)
    bad = ["' OR '1'='1", "andrew'--", "' UNION SELECT 1,'andrew','x',1--", "'; DROP TABLE users;--", "1);DELETE FROM users;--"]
    for p in bad:
        assert reg(client, p).status_code == 400
        assert login(client, p, p) == 401 and login(client, "andrew", p) == 401
        assert client.post("/api/share", json={"coll": p}, headers=H).status_code == 404
        assert client.delete("/api/sessions/" + quote(p, safe=""), headers=H).status_code == 400
        client.mod._rl.clear()
    data = {"lists": [], "colls": [{"id": "c_abcd", "title": bad[3], "items": ["mojito", *bad]}], "notes": {"mojito": bad[3]}}
    assert client.put("/api/state", json={"base": 0, "data": data}, headers=H).status_code == 200
    got = client.get("/api/state").json()["data"]
    assert got["notes"]["mojito"] == bad[3] and got["colls"][0]["items"] == ["mojito"]
    assert client.mod.q("SELECT count(*) n FROM users", one=True)["n"] == 1


def test_login_cannot_imitate_another(client):
    assert reg(client).status_code == 200
    for name in ("andrew\n", "andrew ", " andrew", "andrew\x00", "аndrew"):       # в последнем первая буква кириллическая
        client.mod._rl.clear()
        assert reg(client, name).json()["error"] == "bad_login"
    data = {"lists": [], "colls": [{"id": "c_abcd", "title": "x", "items": ["negroni\n", "mojito"]}]}
    client.put("/api/state", json={"base": 0, "data": data}, headers=H)
    assert client.get("/api/state").json()["data"]["colls"][0]["items"] == ["mojito"]


def test_body_without_declared_size_is_refused(client):
    r = client.post("/api/login", content=(b" " * 1024 for _ in range(3)), headers={**H, "Content-Type": "application/json"})
    assert r.status_code == 411
    assert client.post("/api/login", content=b" " * 600_000, headers={**H, "Content-Type": "application/json"}).status_code == 413


def test_odd_json_is_not_a_server_error(client):
    reg(client)
    send = lambda b: client.put("/api/state", content=b, headers={**H, "Content-Type": "application/json"})  # noqa: E731
    assert send(b'{"base":0,"data":{"notes":{"mojito":"\\ud800"}}}').status_code == 400
    r = send(b'{"base":NaN,"data":{}}')
    assert r.status_code == 422 and r.json() == {"error": "bad_request"}
    r = client.post("/api/login", json={"login": "andrew", "password": "topsecret", "pow": 1}, headers=H)
    assert r.status_code == 422 and "topsecret" not in r.text            # присланный пароль в ответе не повторяем


def test_simultaneous_share_gives_one_link(client):
    reg(client)
    client.put("/api/state", json={"base": 0, "data": {"lists": [], "colls": [{"id": "c_abcd", "title": "x", "items": []}]}}, headers=H)
    q, rival = client.mod.q, []

    def slow(sql, args=(), one=False):                                   # между проверкой и записью успевает второе нажатие
        res = q(sql, args, one)
        if sql.startswith("SELECT slug FROM shares") and not rival:
            rival.append("rival-slug")
            q("INSERT INTO shares(slug, user_id, coll_id, created) VALUES('rival-slug', 1, 'c_abcd', 0)")
        return res
    client.mod.q = slow
    r = client.post("/api/share", json={"coll": "c_abcd"}, headers=H)
    assert rival and r.status_code == 200 and r.json()["slug"] == "rival-slug"


def test_stranger_does_not_lock_owner_out(client):
    client.mod.TRUST_PROXY = True
    reg(client)
    for _ in range(client.mod.FAILS_IP):
        assert login(client, pw="wrong", ip="1.1.1.1") == 401
    client.mod._rl = {k: v for k, v in client.mod._rl.items() if "fail:" in k}         # общий лимит входов здесь не проверяем
    assert login(client, ip="1.1.1.1") == 429                            # тому, кто подбирал, закрыто даже с верным паролем
    assert login(client, ip="2.2.2.2") == 200
    client.mod.FAILS_ALL = client.mod.FAILS_IP + 2                       # перебор с многих адресов всё равно остановим
    assert [login(client, "ANDREW", "wrong", f"3.3.3.{i}") for i in range(3)] == [401, 401, 429]


def test_ipv6_network_counts_as_one_address(client):
    client.mod.TRUST_PROXY = True
    ip = lambda x: client.mod.client_ip(SimpleNamespace(headers={"x-forwarded-for": x}, client=None))  # noqa: E731
    assert ip("2001:db8:1:2::1") == ip("2001:db8:1:2:ffff::9") != ip("2001:db8:1:3::1")
    assert ip("::ffff:1.2.3.4") == "1.2.3.4" and ip("6.6.6.6, 1.2.3.4") == "1.2.3.4" and len(ip("x" * 999)) == 64


def test_session_cookie_on_https(client, monkeypatch):
    monkeypatch.setenv("BAR_COOKIE_SECURE", "1")
    mod = importlib.reload(client.mod)
    with TestClient(mod.app, base_url="https://bar.test") as c:
        set_ = reg(c, "https_user").headers["set-cookie"]
        assert set_.startswith("__Host-bar_sid=") and "domain" not in set_.lower()
        assert all(x in set_ for x in ("Secure", "HttpOnly", "Path=/", "SameSite=lax"))
        assert c.get("/api/me").status_code == 200 and c.get("http://bar.test/api/me").status_code == 401
        gone = c.post("/api/logout", headers=H).headers["set-cookie"]
        assert "Secure" in gone                                          # без Secure браузер не дал бы стереть cookie с __Host-


def test_pages_forbid_foreign_scripts():
    policies = set()
    for page in SITE.glob("*.html"):
        html = page.read_text(encoding="utf-8")
        policies.add(re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', html)[1])
        assert not re.search(r"<script(?![^>]*\bsrc=)|\son\w+=|javascript:", html), page.name    # встроенный скрипт CSP не пропустит
    assert len(policies) == 1 and "script-src 'self';" in policies.pop()


def test_foreign_styles_do_not_block_pages():
    """Пока чужой сервер молчит, обычная таблица стилей не даёт странице открыться."""
    pages = list((Path(__file__).parent.parent / "site").glob("*.html"))
    links = [x for p in pages for x in re.findall(r"<link[^>]*rel=\"stylesheet\"[^>]*>", p.read_text(encoding="utf-8")) if "https://" in x]
    assert len(links) == len(pages) and all('media="print" data-fonts' in x for x in links)


def test_all_dependencies_are_pinned():
    lines = (SITE.parent / "server/requirements.txt").read_text(encoding="utf-8").splitlines()
    names = {ln.split("==")[0] for ln in lines if ln and not ln.startswith("#")}
    assert all("==" in ln for ln in lines if ln and not ln.startswith("#")) and {"starlette", "pydantic", "anyio", "idna", "h11"} <= names


def test_odd_strings_in_auth_are_not_server_errors(client):
    reg(client)
    bad = ["\\ud800" * 9, "я" * 8]
    for c in ("1.000000000000." + "я" * 16, "1.000000000000.\\ud800", "a.b"):
        r = client.post("/api/login", content='{"login":"andrew","password":"secret123","pow":{"c":"%s","n":"1"}}' % c,
                        headers={**H, "Content-Type": "application/json"})
        assert r.status_code == 400 and r.json()["error"] == "bad_pow"
    p = solve(client)
    r = client.post("/api/register", content='{"login":"ivan","password":"%s","pow":{"c":"%s","n":"%s"}}' % (bad[0], p["c"], p["n"]),
                    headers={**H, "Content-Type": "application/json"})
    assert r.status_code == 400
    p = solve(client)
    r = client.post("/api/login", content='{"login":"\\ud800aa","password":"secret123","pow":{"c":"%s","n":"%s"}}' % (p["c"], p["n"]),
                    headers={**H, "Content-Type": "application/json"})
    assert r.status_code in (400, 401)
    r = client.post("/api/password", content='{"old":"secret123","new":"%s"}' % bad[0], headers={**H, "Content-Type": "application/json"})
    assert r.status_code == 400
    assert reg(client, "maria", bad[1]).status_code == 200              # обычный пароль не на латинице подходит


def test_share_date_follows_collection(client, monkeypatch):
    reg(client)
    clock = [1_000_000_000]
    monkeypatch.setattr(client.mod, "now", lambda: clock[0])
    reg(client, "olga")
    coll = {"id": "c_abcd", "title": "Летние", "desc": "", "items": ["mojito"], "created": 1}
    data = {"lists": [], "colls": [coll]}
    client.put("/api/state", json={"base": 0, "data": data}, headers=H)
    slug = client.post("/api/share", json={"coll": "c_abcd"}, headers=H).json()["slug"]
    date = lambda: client.get(f"/api/share/{slug}").json()["updated"]
    first = date()
    clock[0] += 100
    data["log"] = [{"id": "d_aaaa", "c": "negroni", "d": "2026-12-20"}]
    client.put("/api/state", json={"base": 1, "data": data}, headers=H)
    assert date() == first                                              # дневник автора дату подборки не меняет
    coll["items"].append("daiquiri")
    client.put("/api/state", json={"base": 2, "data": data}, headers=H)
    assert date() == first + 100
