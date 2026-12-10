"""Export the Rollout Tracker SQLite DB to client/public/data.json (the published snapshot).

Usage: python3 script/export_snapshot.py [path/to/data.db] [out.json]
"""
import sys, json, re, sqlite3, datetime as dt, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
db_path = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "data.db")
out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "client" / "public" / "data.json"
BOOL = {"in_set", "focus", "restricted", "paused"}
camel = lambda s: re.sub(r"_([a-z])", lambda m: m[1].upper(), s)

db = sqlite3.connect(db_path); db.row_factory = sqlite3.Row
def rows(sql):
    return [{camel(k): (bool(r[k]) if k in BOOL else r[k]) for k in r.keys()} for r in db.execute(sql)]

data = {
    "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
    "source": "Rollout Tracker database (data.db), last synced from Ahmed's Sales Pipeline Tracker AB.xlsx (SharePoint: Incentive Games Operations > Documents > Sales > RM Sales)",
    "deals": rows("select * from deals order by id"),
    "shares": rows("select * from shares order by id"),
    "markets": rows("select * from markets order by rowid"),
    "events": rows("select * from events order by id desc"),
}
out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
print(f"{out}: {len(data['deals'])} deals, {len(data['shares'])} shares, {len(data['markets'])} markets, {len(data['events'])} events")
