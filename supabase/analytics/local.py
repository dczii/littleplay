"""Start the loopback-only LittlePlay Metabase sandbox and verify the sample dashboard."""
from pathlib import Path
import json
import os
import secrets
import subprocess
import sys
import time
from urllib.request import Request, urlopen
from urllib.error import URLError

os.chdir(Path(__file__).resolve().parent)
os.umask(0o077)
folder = Path.home() / ".config/littleplay-metabase"
folder.mkdir(mode=0o700, parents=True, exist_ok=True)
env = folder / "compose.env"
login = folder / "login.txt"
base = "http://127.0.0.1:3000"
if not env.exists() and not login.exists():
    with env.open("x") as f:
        for key in ["METADATA_PASSWORD", "SAMPLE_PASSWORD", "READER_PASSWORD", "ENCRYPTION_SECRET", "SESSION_SECRET"]:
            print(key + "=" + secrets.token_hex(32), file=f)
    with login.open("x") as f:
        print(base, "admin@littleplay.local", secrets.token_urlsafe(24) + "A7!", sep="\n", file=f)
_, email, password = login.read_text().splitlines()
config = dict(line.split("=", 1) for line in env.read_text().splitlines())
compose = ["docker", "compose", "--env-file", str(env)]
subprocess.run(compose + ["up", "-d"], env={**os.environ, **config}, check=True)
port = subprocess.check_output(compose + ["port", "metabase", "3000"], text=True).strip()
if port != "127.0.0.1:3000":
    sys.exit("Unexpected port binding. Check the Compose project.")

headers = {"Content-Type": "application/json"}


def api(path, data=None):
    body = json.dumps(data).encode() if data is not None else None
    request = Request(base + "/api/" + path, body, headers)
    with urlopen(request, timeout=30) as response:
        return json.load(response)


for _ in range(120):
    try:
        if api("health").get("status") == "ok":
            break
    except (URLError, ConnectionError, TimeoutError):
        pass
    time.sleep(2)
else:
    sys.exit("Metabase did not start. Inspect docker compose logs.")

token = api("session/properties").get("setup-token")
if token:
    api("setup", {"token": token, "database": None,
                  "user": {"first_name": "LittlePlay", "last_name": "Admin", "email": email, "password": password},
                  "prefs": {"site_name": "LittlePlay", "allow_tracking": False}})
headers["X-Metabase-Session"] = api("session", {"username": email, "password": password})["id"]
personal = api("user/current")["personal_collection_id"]
name = "LittlePlay · Sample data"
db = next((d for d in api("database")["data"] if d["name"] == name), None)
if not db:
    db = api("database", {"name": name, "engine": "postgres", "details": {
        "host": "sample", "port": 5432, "dbname": "littleplay", "user": "littleplay_metabase",
        "password": config["READER_PASSWORD"], "ssl": False,
        "schema-filters-type": "inclusion", "schema-filters-patterns": "analytics_reports"}})


def dashboard():
    items = api(f"collection/{personal}/items?models=dashboard")["data"]
    return next((item for item in items if item["name"] == name), None)


if not dashboard():
    subprocess.run([sys.executable, "dashboard.py"], check=True, env={
        "PATH": os.environ["PATH"], "MB_URL": base, "MB_DATABASE_ID": str(db["id"]),
        "MB_COLLECTION_ID": str(personal), "MB_SESSION": headers["X-Metabase-Session"],
        "MB_DASHBOARD_NAME": name,
    })
path = "dashboard/" + str(dashboard()["id"])
report = api(path)
if len(report["tabs"]) != 4 or len(report["dashcards"]) != 14:
    sys.exit("The dashboard layout differs from the sample.")
for card in report["dashcards"]:
    result = api(f"card/{card['card_id']}/query", {"parameters": [
        {"id": "days", "type": "number/=", "value": [30], "target": ["variable", ["template-tag", "days"]]}]})
    if result.get("error"):
        sys.exit("Query failed for " + card["card"]["name"])
    print(card["card"]["name"], len(result["data"]["rows"]), "rows")
print(base + "/" + path)
print("Login details saved in", login)
