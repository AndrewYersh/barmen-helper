"""Список файлов и версия приложения для service worker.

Приложение открывается из кэша, а не из сети, поэтому браузер узнаёт о правках только по новой версии.
Версия это отпечаток содержимого site/, запускаем после любых правок сайта:

    python src/build_app.py           записать в site/sw.js
    python src/build_app.py --check   только проверить (код возврата 1, если версия устарела)
"""
import hashlib
import json
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
SW = SITE / "sw.js"
TEXT = {".html", ".css", ".js", ".json", ".svg"}
BLOCK = re.compile(r"/\* build:start \*/.*?/\* build:end \*/", re.S)


def block() -> str:
    files = sorted(p for p in SITE.rglob("*") if p.is_file() and p != SW and not p.name.startswith("."))
    digest = hashlib.sha256()
    for p in files:
        body = p.read_bytes()
        if p.suffix in TEXT:                       # git на Windows меняет переводы строк, на версию это не влияет
            body = body.replace(b"\r\n", b"\n")
        digest.update(p.relative_to(SITE).as_posix().encode() + b"\0" + body + b"\0")
    names = [p.relative_to(SITE).as_posix() for p in files]
    return (f'/* build:start */\nconst VERSION = "{digest.hexdigest()[:10]}";\n'
            f"const FILES = {json.dumps(names, ensure_ascii=False, indent=2)};\n/* build:end */")


def main(check: bool = False) -> int:
    old = SW.read_text(encoding="utf-8")
    new = BLOCK.sub(lambda _: block(), old)
    if check:
        print("Версия приложения актуальна" if old == new else "Версия устарела: python src/build_app.py")
        return int(old != new)
    if old != new:
        SW.write_text(new, encoding="utf-8")
    print("Приложение:", re.search(r'VERSION = "(\w+)"', new).group(1))
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
