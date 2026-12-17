"""Create a new LittlePlay dashboard in an existing restricted Metabase collection."""
import json
import os
import uuid
from urllib.error import HTTPError
from urllib.request import Request, urlopen

base = os.environ["MB_URL"].rstrip("/")
database = int(os.environ["MB_DATABASE_ID"])
collection = int(os.environ["MB_COLLECTION_ID"])
if not base.startswith(("https://", "http://127.0.0.1:")):
    raise SystemExit("Use HTTPS or loopback for local tests.")
headers = {"Content-Type": "application/json"}
if os.getenv("MB_API_KEY"):
    headers["X-API-Key"] = os.environ["MB_API_KEY"]
else:
    headers["X-Metabase-Session"] = os.environ["MB_SESSION"]


def api(path, data, method="POST"):
    request = Request(base + "/api/" + path, json.dumps(data).encode(), headers, method=method)
    try:
        with urlopen(request, timeout=30) as response:
            return json.load(response)
    except HTTPError as error:
        raise SystemExit(f"{path} returned {error.code}: {error.read(400)!r}") from error


# Each query runs solely against the small-cell-suppressed reporting views.
cards = {
    "Settings": [
        ("Default setup share (%)", "scalar", "settings", """
          select round(100.0 * coalesce(sum(saves) filter (where watch_min=15 and rest_min=30),0)
            / nullif(sum(saves),0),1) as percent from totals where stage='setup'"""),
        ("Timer choices by stage", "table", "settings", """
          select stage, watch_min, rest_min, sum(saves) as saves from totals
          group by 1,2,3 order by saves desc"""),
        ("Setup watch minutes", "bar", "settings", """
          select watch_min, sum(saves) as saves from totals where stage='setup' group by 1 order by 1"""),
        ("Setup break minutes", "bar", "settings", """
          select rest_min, sum(saves) as saves from totals where stage='setup' group by 1 order by 1"""),
        ("Weighted median minutes by stage", "table", "settings", """
          select stage,
            min(watch_min) filter (where by_watch * 2 >= total) as watch_min,
            min(rest_min) filter (where by_rest * 2 >= total) as rest_min
          from (select *, sum(saves) over (partition by stage order by watch_min) by_watch,
            sum(saves) over (partition by stage order by rest_min) by_rest,
            sum(saves) over (partition by stage) total from totals) ranked group by stage"""),
    ],
    "Clicks": [
        ("Actions by screen", "table", "actions", """
          select screen, action, input, sum(clicks) as clicks from totals group by 1,2,3 order by 4 desc"""),
        ("Input method", "bar", "actions", "select input, sum(clicks) as clicks from totals group by 1"),
        ("Daily actions", "line", "actions", "select day, sum(clicks) as clicks from totals group by 1 order by 1"),
    ],
    "Content": [
        ("Selections by collection", "bar", "content", """
          select collection, sum(additions) as additions from totals group by 1 order by 2 desc"""),
        ("Selections by source", "bar", "content", "select source, sum(additions) as additions from totals group by 1"),
    ],
    "Timer use": [
        ("Foreground utilization (%)", "scalar", "windows", """
          select round(100.0 * sum(foreground_seconds) / nullif(sum(windows*watch_min*60),0),1) as percent
          from totals where outcome in ('expired','ended_early')"""),
        ("Observed outcomes", "bar", "windows", """
          select outcome, sum(windows) as windows from totals where outcome <> 'started' group by 1"""),
        ("Windows started by configuration", "table", "windows", """
          select watch_min, rest_min, sum(windows) as starts from totals where outcome='started'
          group by 1,2 order by 3 desc"""),
        ("Configured and foreground minutes", "table", "windows", """
          select day, sum(windows*watch_min) as configured, round(sum(foreground_seconds)/60.0,1) as foreground
          from totals where outcome in ('expired','ended_early') group by 1 order by 1"""),
    ],
}

dashboard = api("dashboard", {
    "name": os.getenv("MB_DASHBOARD_NAME", "LittlePlay usage"), "collection_id": collection,
    "description": "Complete UTC days. Latest seven days provisional. Daily groups under ten omitted. "
                   "Edits include stepper taps. Selections are additions. Timer use measures foreground time.",
})
path = "dashboard/" + str(dashboard["id"])
print(base + "/" + path, flush=True)
tabs, layout = [], []
for tab, questions in cards.items():
    tab_id = -1 - len(tabs)
    tabs.append({"id": tab_id, "name": tab})
    for position, (title, display, view, query) in enumerate(questions):
        sql = ("with totals as (select * from analytics_reports." + view +
               " where day >= (now() at time zone 'UTC')::date - {{days}}::int "
               "and day < (now() at time zone 'UTC')::date) " + query.strip())
        tag = {"id": str(uuid.uuid4()), "name": "days", "display-name": "Days",
               "type": "number", "default": 30, "required": True}
        card = api("card", {
            "name": title, "collection_id": collection, "display": display, "visualization_settings": {},
            "dataset_query": {"database": database, "type": "native",
                              "native": {"query": sql, "template-tags": {"days": tag}}},
        })
        layout.append({
            "id": -1 - len(layout), "card_id": card["id"], "dashboard_tab_id": tab_id,
            "row": 6 * (position // 2), "col": 12 * (position % 2), "size_x": 12, "size_y": 6,
            "visualization_settings": {},
            "parameter_mappings": [{"parameter_id": "days", "card_id": card["id"],
                                    "target": ["variable", ["template-tag", "days"]]}],
        })

api(path, {"tabs": tabs, "dashcards": layout, "parameters": [
    {"id": "days", "name": "Complete UTC days", "slug": "days", "type": "number/=",
     "default": [30], "required": True}
]}, "PUT")
print(f"Created {len(layout)} cards in {len(tabs)} tabs.")
