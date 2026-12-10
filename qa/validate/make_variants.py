"""Write test copies of the sheet with known edits. python3 make_variants.py <latest.xlsx> <outdir>"""
import sys, datetime as dt, openpyxl, pathlib
src, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(exist_ok=True)
def load():
    wb = openpyxl.load_workbook(src, data_only=True); return wb, wb["Sales Pipeline"]
def row_of(ws, op, mk):
    for r in range(2, ws.max_row + 1):
        if ws.cell(r, 1).value == op and ws.cell(r, 2).value == mk: return r
    raise KeyError((op, mk))

# flip: one operator flipped to Signed (the QA example)
wb, ws = load(); r = row_of(ws, "888", "Alberta"); ws.cell(r, 3).value = "Signed"; ws.cell(r, 4).value = "Yes"
wb.save(out / "flip.xlsx")

# many: a spread of edits that hit every rule
wb, ws = load()
r = row_of(ws, "888", "Alberta"); ws.cell(r, 3).value = "Signed"; ws.cell(r, 4).value = "Yes"
r = row_of(ws, "AGLC", "Alberta"); ws.cell(r, 3).value = "in discussion"
r = row_of(ws, "Bet365", "Ontario"); ws.cell(r, 5).value = "2027/04"
r = row_of(ws, "Bet99", "Alberta"); ws.cell(r, 6).value = dt.datetime(2026, 11, 20)
r = row_of(ws, "Bet99", "Ontario"); ws.cell(r, 6).value = dt.datetime(2027, 1, 15)
r = row_of(ws, "BetMGM", "Alberta"); ws.cell(r, 7).value = 9; ws.cell(r, 8).value = None
r = row_of(ws, "BetMGM", "Ontario"); ws.cell(r, 6).value = None
r = row_of(ws, "Betsson", "Ontario"); ws.cell(r, 5).value = "Q3 2027"; ws.cell(r, 13).value = "Now  keen\u200b again"
r = row_of(ws, "Betty", "Alberta"); ws.cell(r, 4).value = "No"
r = row_of(ws, "Bet365", "Alberta"); ws.cell(r, 1).value = None  # removed from the sheet
n = ws.max_row
for i, row in enumerate([
    ("NewCo Gaming", "Ontario", "Signed", "Yes", "06/2027", None, 0.07, 0.2, 0.1, 0.125, None, "Direct", "New partner"),
    ("NewCo Gaming", "UK", "in discussion", "No", dt.datetime(2027, 3, 1), None, 7, 20, None, None, None, None, None),
    ("Tiny Op", "Malta", "not approached/pending intro", None, None, None, None, None, None, None, None, None, "Old source: list"),
    ("Live Op", "Spain", None, None, None, dt.datetime(2026, 12, 1), None, None, None, None, None, None, None),
    ("Skip Op", "Narnia", "Signed", "Yes", None, None, None, None, None, None, None, None, None),
    ("888", "Ontario", "not approached/pending intro", "No", None, None, None, None, None, None, None, None, None),
    ("  Fan   Duel ", "New Jersey", None, None, None, None, None, None, None, None, None, None, None),
], start=1):
    for j, v in enumerate(row, start=1): ws.cell(n + i, j).value = v
ou = wb["Old - USA"]
for r in range(2, ou.max_row + 1):
    if ou.cell(r, 1).value in ("PokerStars", "Parx", "Jackpocket"): ou.cell(r, 11).value = "Signed"
wb.save(out / "many.xlsx")

# dates: add a Date Signed column with real and text dates
wb, ws = load(); c = ws.max_column + 1; ws.cell(1, c).value = "Date Signed"
vals = {("Bet365", "Ontario"): dt.datetime(2026, 3, 9), ("Bet99", "Alberta"): "05/11/2026", ("Bet99", "Ontario"): "2026-10-3",
        ("BetMGM", "Alberta"): "31.12.2025", ("Betsson", "Ontario"): "31/02/2026", ("888", "Alberta"): None}
for (op, mk), v in vals.items(): ws.cell(row_of(ws, op, mk), c).value = v
r = row_of(ws, "888", "Alberta"); ws.cell(r, 3).value = "Signed"; ws.cell(r, 4).value = "Yes"
wb.save(out / "dates.xlsx")
print("written", sorted(p.name for p in out.glob("*.xlsx")))
