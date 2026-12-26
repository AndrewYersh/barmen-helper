"""Тесты бэкенда: python -m pytest server -q"""
import hashlib
import importlib
import os
import sys
import tempfile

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


def test_ping_from_other_origin(client):
    r = client.get("/api/ping", headers={"Origin": "https://example.github.io"})
    assert r.json() == {"ok": True}
    assert r.headers["access-control-allow-origin"] == "*" and r.headers["cache-control"] == "no-store"
    assert "access-control-allow-origin" not in client.get("/api/pow").headers     # остальное API другим сайтам закрыто
