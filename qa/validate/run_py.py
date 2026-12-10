"""Run the original sync.py on a throwaway copy of the DB and dump the result.
python3 qa/validate/run_py.py <original sync.py> <original data.db> <xlsx> <out.json>"""
import sys, json, re, shutil, sqlite3, subprocess, tempfile, pathlib
sync_py, db, xlsx, out = sys.argv[1:5]
tmp = pathlib.Path(tempfile.mkdtemp()); (tmp / "sync").mkdir()
shutil.copy(sync_py, tmp / "sync" / "sync.py")
src = sqlite3.connect(db); dst = sqlite3.connect(tmp / "data.db"); src.backup(dst); dst.close(); src.close()
subprocess.run([sys.executable, tmp / "sync" / "sync.py", xlsx, "--dry-run"], check=True, capture_output=True)
dry = next((tmp / "sync").glob("report-*-dry.md")).read_text()
subprocess.run([sys.executable, tmp / "sync" / "sync.py", xlsx], check=True, capture_output=True)
c = sqlite3.connect(tmp / "data.db"); c.row_factory = sqlite3.Row
camel = lambda s: re.sub(r"_([a-z])", lambda m: m[1].upper(), s)
deals = [{camel(k): r[k] for k in r.keys() if k != "updated_at"} for r in c.execute("select * from deals order by id")]
events = [{"dealId": r["deal_id"], "label": r["label"], "field": r["field"], "oldValue": r["old_value"], "newValue": r["new_value"]} for r in c.execute("select * from events order by id")]
json.dump({"report": dry, "deals": deals, "events": events}, open(out, "w"), ensure_ascii=False, indent=1)
print(dry.splitlines()[0:6])
