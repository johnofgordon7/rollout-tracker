"""Compare TS port output with the Python sync.py output. python3 compare.py py.json ts.json"""
import sys, json, difflib
py, ts = (json.load(open(p)) for p in sys.argv[1:3])
ok = True
if py["report"] != ts["report"]:
    ok = False; print("REPORT DIFFERS"); print("".join(difflib.unified_diff(py["report"].splitlines(1), ts["report"].splitlines(1), "python", "ts")))
pd = {d["id"]: d for d in py["deals"]}; td = {d["id"]: d for d in ts["deals"]}
if pd.keys() != td.keys(): ok = False; print("DEAL IDS DIFFER", sorted(pd.keys() ^ td.keys()))
nd = 0
for i in sorted(pd.keys() & td.keys()):
    for f in pd[i]:
        a, b = pd[i][f], td[i].get(f)
        if a != b and not (isinstance(a, float) and isinstance(b, (int, float)) and abs(a - b) < 1e-12):
            nd += 1; ok = False
            if nd <= 20: print(f"deal {i} {pd[i]['operator']} · {pd[i]['market']} {f}: py={a!r} ts={b!r}")
if py["events"] != ts["events"]: ok = False; print(f"EVENTS DIFFER py={len(py['events'])} ts={len(ts['events'])}")
print(f"{'MATCH' if ok else 'MISMATCH'}: {len(pd)} deals, {len(py['events'])} events, report {len(py['report'].splitlines())} lines; field diffs {nd}")
sys.exit(0 if ok else 1)
