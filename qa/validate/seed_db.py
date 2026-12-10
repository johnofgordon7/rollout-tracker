"""Build a pre-sync DB from the original server/seed.json (the state before the first monthly sync).
python3 seed_db.py <seed.json> <out.db>"""
import sys, json, sqlite3, re
seed = json.load(open(sys.argv[1])); db = sqlite3.connect(sys.argv[2])
db.executescript("""
CREATE TABLE deals (id INTEGER PRIMARY KEY AUTOINCREMENT, operator TEXT NOT NULL, group_name TEXT NOT NULL, market TEXT NOT NULL,
 sales_status TEXT NOT NULL DEFAULT 'Not started', work_order TEXT NOT NULL DEFAULT '', date_signed TEXT, go_live_eta TEXT, go_live_date TEXT,
 live_status TEXT NOT NULL DEFAULT 'Not live', integration TEXT NOT NULL DEFAULT '', rev_share REAL, tax REAL, bonus REAL, platform_fee REAL,
 owner TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', updated_at TEXT);
CREATE TABLE shares (id INTEGER PRIMARY KEY AUTOINCREMENT, market TEXT NOT NULL, group_name TEXT NOT NULL, brands TEXT NOT NULL DEFAULT '',
 share_mid REAL, share_low REAL, share_high REAL, in_set INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '');
CREATE TABLE markets (name TEXT PRIMARY KEY, region TEXT NOT NULL, focus INTEGER NOT NULL DEFAULT 0, type TEXT NOT NULL DEFAULT '',
 confidence TEXT NOT NULL DEFAULT '', access TEXT NOT NULL DEFAULT '', basis TEXT NOT NULL DEFAULT 'none', restricted INTEGER NOT NULL DEFAULT 0,
 paused INTEGER NOT NULL DEFAULT 0, target REAL NOT NULL DEFAULT 0.8);
CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, deal_id INTEGER NOT NULL, label TEXT NOT NULL, field TEXT NOT NULL,
 old_value TEXT, new_value TEXT, at TEXT NOT NULL);""")
snake = lambda s: re.sub(r"([A-Z])", lambda m: "_" + m[1].lower(), s)
def ins(t, d):
    d = {snake(k): (int(v) if isinstance(v, bool) else v) for k, v in d.items() if k != "id"}
    db.execute(f"insert into {t} ({','.join(d)}) values ({','.join('?' * len(d))})", list(d.values()))
for m in seed["markets"]: ins("markets", m)
for s in seed["shares"]: ins("shares", s)
for o in seed["operators"]: ins("deals", dict(o, updatedAt="2026-12-01T00:00:00Z"))
db.commit(); print(sys.argv[2], db.execute("select count(*) from deals").fetchone())
