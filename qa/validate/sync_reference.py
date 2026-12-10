"""Monthly sync: Ahmed's Sales Pipeline Tracker AB.xlsx -> Rollout Tracker database.

Usage: python3 sync/sync.py <xlsx> [--dry-run]
The spreadsheet is the master for the fields it holds. App-only details
(owner, notes typed in the app, research rows) are kept. Every changed
tracked field is written to the change log with today's date.
"""
import sys, re, json, shutil, sqlite3, datetime as dt, pathlib, collections
import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = ROOT / "data.db"
TODAY = dt.date.today()
NOW = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")

MKT = {"UK": "United Kingdom", "Malta": "MGA licensees", "MGA": "MGA licensees"}
KEEP = {"New Jersey", "Pennsylvania", "Michigan", "Ontario", "Alberta", "Quebec", "United Kingdom",
        "South Africa", "MGA licensees", "Spain", "Italy", "Portugal", "Greece", "Romania"}
US = ["New Jersey", "Pennsylvania", "Michigan"]
RANK = {"Not started": 0, "Not approached": 1, "In discussion": 2, "Contract sent": 3, "Signed": 4}
TRACKED = ["salesStatus", "workOrder", "dateSigned", "goLiveEta", "goLiveDate", "liveStatus"]
COLS = {"operator": "operator", "groupName": "group_name", "market": "market", "salesStatus": "sales_status",
        "workOrder": "work_order", "dateSigned": "date_signed", "goLiveEta": "go_live_eta", "goLiveDate": "go_live_date",
        "liveStatus": "live_status", "integration": "integration", "revShare": "rev_share", "tax": "tax", "bonus": "bonus",
        "platformFee": "platform_fee", "owner": "owner", "notes": "notes", "source": "source"}

sys.path.insert(0, "/home/user/workspace/cov/tracker")
from cco import group  # same operator -> group mapping used for the seed


def norm(s):
    return re.sub(r"\s+", " ", str(s or "").replace("\u200b", "")).strip()


def key(op, m):
    return (norm(op).lower(), m)


def to_date(v):
    if isinstance(v, dt.datetime): return v.date()
    if isinstance(v, dt.date): return v
    if isinstance(v, str):
        for f in ("%d/%m/%Y", "%Y-%m-%d", "%d.%m.%Y"):
            try: return dt.datetime.strptime(v.strip(), f).date()
            except ValueError: pass
    return None


def to_eta(v):
    if isinstance(v, (dt.datetime, dt.date)): return f"{v.year}-{v.month:02d}", None
    if isinstance(v, str):
        m = re.match(r"^\s*(\d{4})[/-](\d{1,2})\s*$", v) or None
        if m: return f"{m[1]}-{int(m[2]):02d}", None
        m = re.match(r"^\s*(\d{1,2})[/-](\d{4})\s*$", v)
        if m: return f"{m[2]}-{int(m[1]):02d}", None
        return None, v.strip() or None
    return None, None


def pctv(v):
    if v is None or v == "": return None
    try: v = float(v)
    except (TypeError, ValueError): return None
    return v / 100 if v > 1 else v


def read_sheet(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb["Sales Pipeline"]
    hdr = [norm(c.value).lower() for c in ws[1]]
    def col(*names):
        for n in names:
            for i, h in enumerate(hdr):
                if h.startswith(n): return i
        return None
    ix = dict(op=col("operator"), mk=col("market"), ss=col("sales status"), wo=col("word order", "work order"),
              ds=col("date signed", "signed date", "contract signed"), eta=col("go-live eta", "go live eta"),
              act=col("actual go-live", "actual go live"), rs=col("rev share"), tax=col("tax"), bon=col("bonus"),
              pf=col("platform fee"), integ=col("integration"), notes=col("notes"))
    g = lambda r, k: (r[ix[k]] if ix[k] is not None and ix[k] < len(r) else None)
    rows, skipped = {}, collections.Counter()
    for r in ws.iter_rows(min_row=2, values_only=True):
        op, mk = norm(g(r, "op")), norm(g(r, "mk"))
        if not op or not mk: continue
        m = MKT.get(mk, mk)
        if m not in KEEP: skipped[m] += 1; continue
        ss, wo = norm(g(r, "ss")).lower(), norm(g(r, "wo"))
        if ss == "signed": s = "Signed" if wo.lower() != "no" else "Contract sent"
        elif ss.startswith("in discussion"): s = "In discussion"
        elif ss.startswith("not approached"): s = "Not approached"
        else: s = "Not started"
        act = to_date(g(r, "act"))
        eta, eta_note = to_eta(g(r, "eta"))
        live = act is not None and act <= TODAY
        d = dict(operator=op, groupName=group(op, m), market=m, salesStatus=s, workOrder=wo,
                 dateSigned=(to_date(g(r, "ds")).isoformat() if ix["ds"] is not None and to_date(g(r, "ds")) else None),
                 goLiveEta=eta, goLiveDate=act.isoformat() if live else None,
                 liveStatus="Live" if live else None, integration=norm(g(r, "integ")),
                 revShare=pctv(g(r, "rs")), tax=pctv(g(r, "tax")), bonus=pctv(g(r, "bon")), platformFee=pctv(g(r, "pf")),
                 sheetNotes="; ".join(x for x in [(lambda n: "" if n.startswith("Old source") else n)(norm(g(r, "notes"))), f"ETA note: {eta_note}" if eta_note else ""] if x),
                 hasDateCol=ix["ds"] is not None)
        if live and s in ("Not started", "Not approached", "In discussion"): d["salesStatus"] = "Signed"  # live implies signed
        k = key(op, m)
        if k in rows and RANK[rows[k]["salesStatus"]] >= RANK[d["salesStatus"]]: continue
        rows[k] = d
    us_signed = []
    if "Old - USA" in wb.sheetnames:
        for r in wb["Old - USA"].iter_rows(min_row=2, values_only=True):
            if r and r[0] and len(r) > 10 and r[10] == "Signed": us_signed.append(norm(r[0]))
    usk = {o.lower() for o in us_signed}
    for k, d in rows.items():
        if d["market"] in US and k[0] in usk and RANK[d["salesStatus"]] < RANK["Signed"]:
            d["salesStatus"] = "Signed"; d["usWide"] = True
    return rows, us_signed, skipped


def main():
    path = sys.argv[1]; dry = "--dry-run" in sys.argv
    sheet, us_signed, skipped = read_sheet(path)
    if not dry:
        bk = ROOT / "sync" / f"backup-{TODAY.isoformat()}.db"
        src = sqlite3.connect(DB); dst = sqlite3.connect(bk); src.backup(dst); dst.close(); src.close()
    db = sqlite3.connect(DB); db.row_factory = sqlite3.Row
    deals = {key(r["operator"], r["market"]): dict(r) for r in db.execute("select * from deals")}
    changes, added, gone = [], [], []
    sync_signed = (TODAY.replace(day=1) - dt.timedelta(days=1)).isoformat()  # month the change happened in

    def apply(existing, new, label):
        upd = {}
        for f in ["salesStatus", "workOrder", "dateSigned", "goLiveEta", "goLiveDate", "liveStatus", "integration",
                  "revShare", "tax", "bonus", "platformFee", "groupName"]:
            if f not in new: continue
            if f == "dateSigned" and not new.get("hasDateCol"): continue
            nv, ov = new[f], existing[COLS[f]]
            if f == "liveStatus":
                if nv is None:  # sheet says not live
                    nv = ov if ov in ("Integrating", "In certification", "Paused") else ("Integrating" if new["salesStatus"] == "Signed" and new.get("goLiveEta") else "Not live")
                    if ov == "Live": nv = "Not live"
            if f in ("revShare", "tax", "bonus", "platformFee") and nv is None: continue  # never blank out commercials
            if f == "integration" and not nv: continue
            if (ov if ov != "" else None) != (nv if nv != "" else None): upd[f] = (ov, nv)
        # newly signed in the sheet with no date: date it to the month it changed
        if upd.get("salesStatus", (None, None))[1] == "Signed" and not existing["date_signed"] and "dateSigned" not in upd:
            upd["dateSigned"] = (None, sync_signed)
        if new.get("sheetNotes") and new["sheetNotes"] not in norm(existing["notes"]):
            upd["notes"] = (existing["notes"], "; ".join(x for x in [new["sheetNotes"], existing["notes"] or ""] if x)[:2000])
        for f, (ov, nv) in upd.items():
            if f in TRACKED: changes.append((existing["id"], label, f, ov, nv))
        if upd and not dry:
            sets = ", ".join(f"{COLS[f]} = ?" for f in upd) + ", updated_at = ?"
            db.execute(f"update deals set {sets} where id = ?", [v[1] for v in upd.values()] + [NOW, existing["id"]])
            for f, (ov, nv) in upd.items():
                if f in TRACKED:
                    db.execute("insert into events (deal_id,label,field,old_value,new_value,at) values (?,?,?,?,?,?)",
                               (existing["id"], label, f, None if ov is None else str(ov), None if nv is None else str(nv), NOW))
        return upd

    updated = 0
    for k, d in sheet.items():
        label = f"{d['operator']} · {d['market']}"
        if k in deals:
            if apply(deals[k], d, label): updated += 1
        else:
            live = d["liveStatus"] or ("Integrating" if d["salesStatus"] == "Signed" and d["goLiveEta"] else "Not live")
            row = dict(d, liveStatus=live, owner="Ahmed", notes=d["sheetNotes"], source="CCO tracker",
                       dateSigned=d["dateSigned"] or (sync_signed if d["salesStatus"] == "Signed" else None))
            added.append(label)
            if not dry:
                f = [c for c in COLS if c in row]
                cur = db.execute(f"insert into deals ({', '.join(COLS[c] for c in f)}, updated_at) values ({', '.join('?' * len(f))}, ?)",
                                 [row[c] for c in f] + [NOW])
                db.execute("insert into events (deal_id,label,field,old_value,new_value,at) values (?,?,?,?,?,?)",
                           (cur.lastrowid, label, "salesStatus", None, row["salesStatus"], NOW))
    # US-wide contracts from the old USA tab
    for m in US:
        for op in us_signed:
            k = key(op, m)
            if k in deals and RANK.get(deals[k]["sales_status"], 0) < RANK["Signed"] and k not in sheet:
                apply(deals[k], dict(salesStatus="Signed", groupName=group(op, m)), f"{op} · {m}")
    for k, r in deals.items():
        if r["source"] == "CCO tracker" and k not in sheet and "US-wide" not in (r["notes"] or ""):
            gone.append(f"{r['operator']} · {r['market']}")
    if not dry: db.commit()

    rep = [f"# Rollout Tracker sync, {TODAY:%d %b %Y}", "",
           f"- Source rows in planned markets: {len(sheet)}",
           f"- Deals updated: {updated}; tracked field changes: {len(changes)}",
           f"- New deals added: {len(added)}",
           f"- In the app but no longer in the sheet (kept, please check): {len(gone)}", ""]
    if changes:
        rep += ["## Changes", "", "| Deal | Field | Was | Now |", "|---|---|---|---|"]
        rep += [f"| {l} | {f} | {o or '–'} | {n or '–'} |" for _, l, f, o, n in changes]
    if added: rep += ["", "## Added", ""] + [f"- {a}" for a in added]
    if gone: rep += ["", "## Missing from the sheet", ""] + [f"- {g}" for g in gone]
    out = ROOT / "sync" / f"report-{TODAY.isoformat()}{'-dry' if dry else ''}.md"
    out.write_text("\n".join(rep) + "\n")
    print("\n".join(rep[:7])); print("report:", out)


if __name__ == "__main__":
    main()
