# Sync port validation (TS shared/sync.ts vs Python sync.py)

Run: `qa/validate/compare.sh ../rollout sync/latest.xlsx` on 2026-12-10. It compares report text, every deal field (incl. ids) and the change log.

| Workbook | Python | TypeScript | Result |
|---|---|---|---|
| latest.xlsx (`sync.py --dry-run`) | 251 rows, 0 updated, 0 changes, 0 added, 0 missing | same | MATCH (285 deals) |
| flip (888 Alberta -> Signed) | 3 changes: salesStatus In discussion->Signed, workOrder No->Yes, dateSigned ->2026-11-30 | same | MATCH |
| many (13 updated, 4 added, 1 missing) | 254 rows, 21 tracked changes, 289 deals, 25 events | same | MATCH |
| dates (Date Signed, date+text formats, invalid date) | 7 changes | same | MATCH |

Same results with TZ=Asia/Tokyo and TZ=America/Los_Angeles. Pre-sync DB seeded from server/seed.json: 0 differences.
