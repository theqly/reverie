"""Import demo pins and update the local OpenSearch index. Python 3, no dependencies."""
import argparse
import base64
import hashlib
import json
import subprocess
import sys
import uuid
from pathlib import Path
from urllib.request import Request, urlopen

DEPLOY = Path(__file__).resolve().parent
TYPES = {".jpg": "jpeg", ".jpeg": "jpeg", ".gif": "gif", ".webp": "webp", ".png": "png"}


def sql(statement):
    command = ["docker", "compose", "exec", "-T", "content-db", "sh", "-c",
               'exec psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"']
    return subprocess.run(command, cwd=DEPLOY, input=statement, text=True,
                          stdout=subprocess.PIPE, check=True).stdout.strip()


def import_folder(args):
    files = sorted(p for p in args.folder.iterdir()
                   if p.is_file() and not p.is_symlink() and p.suffix.lower() in TYPES)
    if not files:
        raise ValueError("В папке нет JPEG, PNG, WebP или GIF")
    for path in files:
        if not 0 < path.stat().st_size <= 10 * 1024 * 1024:
            print("Пропущен файл вне лимита 10 МБ:", path.name)
            continue
        data = path.read_bytes()
        valid = {"jpeg": data.startswith(b"\xff\xd8\xff"), "png": data.startswith(b"\x89PNG\r\n\x1a\n"),
                 "gif": data.startswith((b"GIF87a", b"GIF89a")),
                 "webp": data.startswith(b"RIFF") and data[8:12] == b"WEBP"}
        kind = next((mime for mime, matches in valid.items() if matches), None)
        if not kind:
            print("Неверный формат:", path.name)
            continue
        name = path.stem.replace("_", " ")[:255]
        pin = uuid.uuid5(args.owner, hashlib.sha256(data).hexdigest())
        if args.dry_run:
            print(pin, name, len(data), "байт")
            continue
        image = f"data:image/{kind};base64," + base64.b64encode(data).decode()
        # Only validated UUIDs, floats, hex and base64 enter the SQL statement.
        inserted = sql(f"""
            WITH added AS (
                INSERT INTO pins (id, name, owner_id, author_id, latitude, longitude)
                VALUES ('{pin}', convert_from(decode('{name.encode().hex()}', 'hex'), 'UTF8'),
                        '{args.owner}', '{args.owner}', {args.lat}, {args.lon})
                ON CONFLICT (id) DO NOTHING RETURNING id
            )
            INSERT INTO pin_images (pin_id, order_number, image_url)
            SELECT id, 1, '{image}' FROM added RETURNING pin_id;
        """)
        print("Добавлен:" if inserted else "Уже есть:", name)


def reindex(port):
    rows = sql("""
        SELECT json_build_object('pin_id', id, 'owner_id', owner_id, 'name', name,
            'description', description, 'address', address, 'created_at', created_at)
        FROM pins ORDER BY id;
    """).splitlines()
    for start in range(0, len(rows), 200):
        lines = []
        for row in rows[start:start + 200]:
            doc = json.loads(row)
            lines.append(json.dumps({"update": {"_id": doc["pin_id"]}}))
            lines.append(json.dumps({"doc": doc, "doc_as_upsert": True}))
        request = Request(f"http://127.0.0.1:{port}/pins/_bulk?refresh=wait_for",
                          data=("\n".join(lines) + "\n").encode(),
                          headers={"Content-Type": "application/x-ndjson"})
        with urlopen(request, timeout=30) as response:
            result = json.load(response)
        if result["errors"]:
            raise ValueError(next(i["update"]["error"] for i in result["items"]
                                  if "error" in i["update"]))
    print("Проиндексировано пинов:", len(rows))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--folder", type=Path)
    mode.add_argument("--reindex", action="store_true")
    parser.add_argument("--owner", type=uuid.UUID)
    parser.add_argument("--lat", type=float, default=0)
    parser.add_argument("--lon", type=float, default=0)
    parser.add_argument("--port", type=int, default=9200)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if args.folder:
        if not args.owner or not args.owner.int:
            parser.error("--folder требует --owner с UUID существующего профиля")
        if not (-90 <= args.lat <= 90 and -180 <= args.lon <= 180):
            parser.error("Проверьте координаты")
    if not args.dry_run and sql("SELECT to_regclass('public.pins') IS NOT NULL;") != "t":
        sys.exit("В content-db нет таблицы pins. Из корня проекта выполните "
                 "docker compose -f deploy/docker-compose.yml up -d --build "
                 "content-service profile-service и повторите запуск.")
    if args.folder:
        import_folder(args)
    if not args.dry_run:
        reindex(args.port)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"Ошибка: {error}. После исправления можно повторить запуск.")
