/**
 * Browser port of sync/sync.py (read_sheet + apply). Applies Ahmed's "Sales Pipeline Tracker AB.xlsx"
 * over the published snapshot in memory. Keep this file in step with the Python reference
 * (qa/validate/sync_reference.py); qa/validate/compare.sh checks the two give the same result.
 *
 * Cells come in as SheetJS values read with cellDates: string | number | boolean | Date | null.
 */
import type { Deal, Event, Snapshot } from "./schema";
import { group } from "./cco-group";

export type Cell = string | number | boolean | Date | null | undefined;
export type Workbook = { sheetNames: string[]; rows: (name: string) => Cell[][] };

const MKT: Record<string, string> = { UK: "United Kingdom", Malta: "MGA licensees", MGA: "MGA licensees" };
const KEEP = new Set(["New Jersey", "Pennsylvania", "Michigan", "Ontario", "Alberta", "Quebec", "United Kingdom",
  "South Africa", "MGA licensees", "Spain", "Italy", "Portugal", "Greece", "Romania"]);
export const US = ["New Jersey", "Pennsylvania", "Michigan"];
const RANK: Record<string, number> = { "Not started": 0, "Not approached": 1, "In discussion": 2, "Contract sent": 3, "Signed": 4 };
export const TRACKED = ["salesStatus", "workOrder", "dateSigned", "goLiveEta", "goLiveDate", "liveStatus"];
const APPLY_FIELDS = ["salesStatus", "workOrder", "dateSigned", "goLiveEta", "goLiveDate", "liveStatus", "integration",
  "revShare", "tax", "bonus", "platformFee", "groupName"] as const;
const INSERT_FIELDS = ["operator", "groupName", "market", "salesStatus", "workOrder", "dateSigned", "goLiveEta", "goLiveDate",
  "liveStatus", "integration", "revShare", "tax", "bonus", "platformFee", "owner", "notes", "source"] as const;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const isDate = (v: unknown): v is Date => v instanceof Date && !isNaN(v.getTime());
/** SheetJS cellDates gives local-time Dates; round to the nearest second so float noise never shifts the day. */
function parts(d: Date) {
  const r = new Date(Math.round(d.getTime() / 1000) * 1000);
  return { y: r.getFullYear(), m: r.getMonth() + 1, d: r.getDate(), H: r.getHours(), M: r.getMinutes(), S: r.getSeconds() };
}
const isoDate = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;

/** Python str() for the cell types openpyxl returns. */
function pyStr(v: Cell): string {
  if (v == null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (isDate(v)) { const p = parts(v); return `${isoDate(p.y, p.m, p.d)} ${pad(p.H)}:${pad(p.M)}:${pad(p.S)}`; }
  return String(v);
}
/** norm(): collapse whitespace, drop zero-width spaces, trim. `s or ""` treats 0, False and "" as empty. */
export function norm(s: Cell): string {
  const v = s === 0 || s === false || s == null || s === "" ? "" : pyStr(s);
  return v.split("\u200b").join("").replace(/\s+/g, " ").trim();
}
export const key = (op: Cell, m: string) => `${norm(op).toLowerCase()}\u0000${m}`;

function validYMD(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}
/** to_date(): Date cells, or strings in %d/%m/%Y, %Y-%m-%d, %d.%m.%Y. Returns ISO date or null. */
export function toDate(v: Cell): string | null {
  if (isDate(v)) { const p = parts(v); return isoDate(p.y, p.m, p.d); }
  if (typeof v === "string") {
    const s = v.trim();
    const fmts: [RegExp, (m: RegExpMatchArray) => [number, number, number]][] = [
      [/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, (m) => [+m[3], +m[2], +m[1]]],
      [/^(\d{4})-(\d{1,2})-(\d{1,2})$/, (m) => [+m[1], +m[2], +m[3]]],
      [/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/, (m) => [+m[3], +m[2], +m[1]]],
    ];
    for (const [re, f] of fmts) {
      const m = s.match(re);
      if (m) { const [y, mo, d] = f(m); if (validYMD(y, mo, d)) return isoDate(y, mo, d); }
    }
  }
  return null;
}
/** to_eta(): Date -> YYYY-MM; "2026/06", "2026-6", "06/2026" -> YYYY-MM; any other text becomes an ETA note. */
export function toEta(v: Cell): [string | null, string | null] {
  if (isDate(v)) { const p = parts(v); return [`${p.y}-${pad(p.m)}`, null]; }
  if (typeof v === "string") {
    let m = v.match(/^\s*(\d{4})[/-](\d{1,2})\s*$/);
    if (m) return [`${m[1]}-${pad(parseInt(m[2], 10))}`, null];
    m = v.match(/^\s*(\d{1,2})[/-](\d{4})\s*$/);
    if (m) return [`${m[2]}-${pad(parseInt(m[1], 10))}`, null];
    return [null, v.trim() || null];
  }
  return [null, null];
}
/** pctv(): 25 -> 0.25, 0.25 -> 0.25, blank or text -> null. */
export function pctv(v: Cell): number | null {
  if (v == null || v === "") return null;
  let n: number;
  if (typeof v === "number") n = v;
  else if (typeof v === "boolean") n = v ? 1 : 0;
  else if (typeof v === "string" && /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(v)) n = parseFloat(v);
  else return null;
  if (!isFinite(n)) return null;
  return n > 1 ? n / 100 : n;
}

export type SheetRow = {
  operator: string; groupName: string; market: string; salesStatus: string; workOrder: string; dateSigned: string | null;
  goLiveEta: string | null; goLiveDate: string | null; liveStatus: string | null; integration: string;
  revShare: number | null; tax: number | null; bonus: number | null; platformFee: number | null;
  sheetNotes: string; hasDateCol: boolean; usWide?: boolean;
};
export type SheetRead = { rows: Map<string, SheetRow>; usSigned: string[]; skipped: Record<string, number>; headers: string[] };

export function readSheet(wb: Workbook, today: string): SheetRead {
  if (!wb.sheetNames.includes("Sales Pipeline")) throw new Error('This workbook has no "Sales Pipeline" sheet. Is it the Sales Pipeline Tracker AB.xlsx file?');
  const all = wb.rows("Sales Pipeline");
  const hdr = (all[0] || []).map((c) => norm(c).toLowerCase());
  const col = (...names: string[]) => { for (const n of names) for (let i = 0; i < hdr.length; i++) if (hdr[i].startsWith(n)) return i; return null; };
  const ix = {
    op: col("operator"), mk: col("market"), ss: col("sales status"), wo: col("word order", "work order"),
    ds: col("date signed", "signed date", "contract signed"), eta: col("go-live eta", "go live eta"),
    act: col("actual go-live", "actual go live"), rs: col("rev share"), tax: col("tax"), bon: col("bonus"),
    pf: col("platform fee"), integ: col("integration"), notes: col("notes"),
  };
  if (ix.op == null || ix.mk == null) throw new Error('The "Sales Pipeline" sheet has no Operator or Market column in row 1.');
  const g = (r: Cell[], k: keyof typeof ix): Cell => { const i = ix[k]; return i != null && i < r.length ? r[i] ?? null : null; };
  const rows = new Map<string, SheetRow>(); const skipped: Record<string, number> = {};
  for (const r of all.slice(1)) {
    if (!r) continue;
    const op = norm(g(r, "op")), mk = norm(g(r, "mk"));
    if (!op || !mk) continue;
    const m = MKT[mk] ?? mk;
    if (!KEEP.has(m)) { skipped[m] = (skipped[m] || 0) + 1; continue; }
    const ss = norm(g(r, "ss")).toLowerCase(), wo = norm(g(r, "wo"));
    let s: string;
    if (ss === "signed") s = wo.toLowerCase() !== "no" ? "Signed" : "Contract sent";
    else if (ss.startsWith("in discussion")) s = "In discussion";
    else if (ss.startsWith("not approached")) s = "Not approached";
    else s = "Not started";
    const act = toDate(g(r, "act"));
    const [eta, etaNote] = toEta(g(r, "eta"));
    const live = act != null && act <= today;
    const n0 = norm(g(r, "notes"));
    const ds = ix.ds != null ? toDate(g(r, "ds")) : null;
    const d: SheetRow = {
      operator: op, groupName: group(op, m), market: m, salesStatus: s, workOrder: wo,
      dateSigned: ds, goLiveEta: eta, goLiveDate: live ? act : null, liveStatus: live ? "Live" : null,
      integration: norm(g(r, "integ")),
      revShare: pctv(g(r, "rs")), tax: pctv(g(r, "tax")), bonus: pctv(g(r, "bon")), platformFee: pctv(g(r, "pf")),
      sheetNotes: [n0.startsWith("Old source") ? "" : n0, etaNote ? `ETA note: ${etaNote}` : ""].filter(Boolean).join("; "),
      hasDateCol: ix.ds != null,
    };
    if (live && ["Not started", "Not approached", "In discussion"].includes(s)) d.salesStatus = "Signed"; // live implies signed
    const k = key(op, m);
    const prev = rows.get(k);
    if (prev && RANK[prev.salesStatus] >= RANK[d.salesStatus]) continue;
    rows.set(k, d);
  }
  const usSigned: string[] = [];
  if (wb.sheetNames.includes("Old - USA")) {
    for (const r of wb.rows("Old - USA").slice(1)) {
      if (r && r[0] && r.length > 10 && r[10] === "Signed") usSigned.push(norm(r[0]));
    }
  }
  const usk = new Set(usSigned.map((o) => o.toLowerCase()));
  rows.forEach((d, k) => {
    if (US.includes(d.market) && usk.has(k.split("\u0000")[0]) && RANK[d.salesStatus] < RANK["Signed"]) { d.salesStatus = "Signed"; d.usWide = true; }
  });
  return { rows, usSigned, skipped, headers: hdr };
}

export type Change = { dealId: number; label: string; field: string; was: string | number | null; now: string | number | null };
export type SyncResult = {
  data: Snapshot;
  today: string; at: string;
  sourceRows: number; updated: number;
  changes: Change[];        // tracked fields: the same list sync.py writes to the change log and report
  otherChanges: Change[];   // commercials, integration, group and notes (applied, not in the change log)
  added: string[]; gone: string[];
  usSigned: string[]; skipped: Record<string, number>;
};

/** End of last month, the date sync.py gives to newly signed deals with no signed date. */
export function lastMonthEnd(today: string) {
  const [y, m] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
}
const blank = (v: unknown) => (v === "" || v === undefined ? null : v);

/** apply(): run the sheet over a snapshot. Decisions use the snapshot as it was before the sync, like sync.py. */
export function applySheet(snap: Snapshot, sheet: SheetRead, opts: { today: string; now?: string }): SyncResult {
  const { today } = opts;
  const now = opts.now || new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const syncSigned = lastMonthEnd(today);
  const deals = snap.deals.map((d) => ({ ...d }));
  const byId = new Map(deals.map((d) => [d.id, d]));
  const orig = new Map<string, Deal>(); // key -> deal as it was (last one wins, like the Python dict)
  for (const d of snap.deals) orig.set(key(d.operator, d.market), d);
  const changes: Change[] = [], otherChanges: Change[] = [], added: string[] = [], gone: string[] = [];
  const newEvents: Event[] = [];
  let nextEvent = Math.max(0, ...snap.events.map((e) => e.id)) + 1;
  let nextDeal = Math.max(0, ...snap.deals.map((d) => d.id)) + 1;
  const str = (v: unknown) => (v == null ? null : typeof v === "number" ? pyNum(v) : String(v));

  const apply = (existing: Deal, nw: Partial<SheetRow>, label: string) => {
    const upd: Record<string, [any, any]> = {};
    for (const f of APPLY_FIELDS) {
      if (!(f in nw)) continue;
      if (f === "dateSigned" && !nw.hasDateCol) continue;
      let nv: any = (nw as any)[f] ?? null; const ov: any = (existing as any)[f] ?? null;
      if (f === "liveStatus") {
        if (nv == null) { // sheet says not live
          nv = ["Integrating", "In certification", "Paused"].includes(ov) ? ov : (nw.salesStatus === "Signed" && nw.goLiveEta ? "Integrating" : "Not live");
          if (ov === "Live") nv = "Not live";
        }
      }
      if (["revShare", "tax", "bonus", "platformFee"].includes(f) && nv == null) continue; // never blank out commercials
      if (f === "integration" && !nv) continue;
      if (blank(ov) !== blank(nv)) upd[f] = [ov, nv];
    }
    // newly signed in the sheet with no date: date it to the month it changed
    if (upd.salesStatus?.[1] === "Signed" && !existing.dateSigned && !("dateSigned" in upd)) upd.dateSigned = [null, syncSigned];
    if (nw.sheetNotes && !norm(existing.notes).includes(nw.sheetNotes)) {
      upd.notes = [existing.notes, cut([nw.sheetNotes, existing.notes || ""].filter(Boolean).join("; "), 2000)];
    }
    for (const [f, [ov, nv]] of Object.entries(upd)) {
      const c = { dealId: existing.id, label, field: f, was: ov, now: nv };
      if (TRACKED.includes(f)) {
        changes.push(c);
        newEvents.push({ id: nextEvent++, dealId: existing.id, label, field: f, oldValue: str(ov), newValue: str(nv), at: now });
      } else otherChanges.push(c);
    }
    if (Object.keys(upd).length) {
      const target = byId.get(existing.id)!;
      for (const [f, [, nv]] of Object.entries(upd)) (target as any)[f] = nv;
      target.updatedAt = now;
    }
    return Object.keys(upd).length > 0;
  };

  let updated = 0;
  sheet.rows.forEach((d, k) => {
    const label = `${d.operator} · ${d.market}`;
    const ex = orig.get(k);
    if (ex) { if (apply(ex, d, label)) updated++; }
    else {
      const live = d.liveStatus || (d.salesStatus === "Signed" && d.goLiveEta ? "Integrating" : "Not live");
      const row: any = { ...d, liveStatus: live, owner: "Ahmed", notes: d.sheetNotes, source: "CCO tracker",
        dateSigned: d.dateSigned || (d.salesStatus === "Signed" ? syncSigned : null) };
      const deal: Deal = { id: nextDeal++, operator: "", groupName: "", market: "", salesStatus: "Not started", workOrder: "", dateSigned: null,
        goLiveEta: null, goLiveDate: null, liveStatus: "Not live", integration: "", revShare: null, tax: null, bonus: null, platformFee: null,
        owner: "", notes: "", source: "", updatedAt: now };
      for (const f of INSERT_FIELDS) if (f in row) (deal as any)[f] = row[f] ?? (deal as any)[f];
      deals.push(deal); byId.set(deal.id, deal);
      added.push(label);
      newEvents.push({ id: nextEvent++, dealId: deal.id, label, field: "salesStatus", oldValue: null, newValue: deal.salesStatus, at: now });
    }
  });
  // US-wide contracts from the old USA tab
  for (const m of US) for (const op of sheet.usSigned) {
    const k = key(op, m); const ex = orig.get(k);
    if (ex && (RANK[ex.salesStatus] ?? 0) < RANK["Signed"] && !sheet.rows.has(k)) apply(ex, { salesStatus: "Signed", groupName: group(op, m) }, `${op} · ${m}`);
  }
  orig.forEach((r, k) => {
    if (r.source === "CCO tracker" && !sheet.rows.has(k) && !(r.notes || "").includes("US-wide")) gone.push(`${r.operator} · ${r.market}`);
  });
  const events = [...newEvents.reverse(), ...snap.events];
  return {
    data: { ...snap, deals, events }, today, at: now,
    sourceRows: sheet.rows.size, updated, changes, otherChanges, added, gone, usSigned: sheet.usSigned, skipped: sheet.skipped,
  };
}

function cut(s: string, n: number) { const a = Array.from(s); return a.length > n ? a.slice(0, n).join("") : s; }
/** Python str() of a float: 0.125 -> "0.125", 2.0 -> "2.0" for REAL columns. Only used for change-log text. */
function pyNum(v: number) { return Number.isInteger(v) ? `${v}.0` : String(v); }
