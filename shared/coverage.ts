import type { Deal, Share, Market } from "./schema";

export const TRACK_START = "2026-12-01"; // signings with no recorded date are placed here unless a go-live proves earlier
export const todayISO = () => new Date().toISOString().slice(0, 10);

export function monthEnd(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
export function monthsBetween(a: string, b: string) {
  const out: string[] = []; let [y, m] = a.split("-").map(Number); const [by, bm] = b.split("-").map(Number);
  while (y < by || (y === by && m <= bm)) { out.push(`${y}-${String(m).padStart(2, "0")}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}
export const fmtMonth = (ym: string) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }); };

/** Effective signed date: recorded date, else the go-live date if that is earlier than tracking start, else tracking start. */
export function signedOn(d: Deal): { date: string | null; estimated: boolean } {
  if (d.salesStatus !== "Signed") return { date: null, estimated: false };
  if (d.dateSigned) return { date: d.dateSigned, estimated: false };
  if (d.goLiveDate && d.goLiveDate < TRACK_START) return { date: d.goLiveDate, estimated: true };
  return { date: TRACK_START, estimated: true };
}
export function liveOn(d: Deal): string | null {
  if (d.liveStatus !== "Live" || !d.goLiveDate) return null;
  return d.goLiveDate;
}
export function projectedLiveOn(d: Deal): string | null {
  const l = liveOn(d); if (l) return l;
  if (d.salesStatus === "Signed" && d.goLiveEta && /^\d{4}-\d{2}$/.test(d.goLiveEta) && !["Paused", "Removed"].includes(d.liveStatus)) return monthEnd(d.goLiveEta);
  return null;
}

export type GroupState = { groupName: string; share: number | null; inSet: boolean; brands: string; signed: boolean; live: boolean; deals: Deal[]; best: string; liveLabel: string };
export type Coverage = { basis: string; signed: number | null; live: number | null; projected: number | null; setTotal: number; setSigned: number; setLive: number; listed: number };

const SR: Record<string, number> = { "Signed": 6, "Contract sent": 5, "In discussion": 4, "Not approached": 2, "Not started": 1, "Lost": 0, "Not pursuing": 0 };
const LR: Record<string, number> = { "Live": 5, "In certification": 4, "Integrating": 3, "Paused": 2, "Removed": 1, "Not live": 0 };

export function groupsFor(market: string, deals: Deal[], shares: Share[], asOf: string): GroupState[] {
  const md = deals.filter((d) => d.market === market);
  const ms = shares.filter((s) => s.market === market);
  const names = Array.from(new Set([...ms.map((s) => s.groupName), ...md.map((d) => d.groupName)]));
  return names.map((g) => {
    const s = ms.find((x) => x.groupName === g);
    const gd = md.filter((d) => d.groupName === g);
    const signed = gd.some((d) => { const x = signedOn(d).date; return !!x && x <= asOf; });
    const live = gd.some((d) => { const x = liveOn(d); return !!x && x <= asOf; });
    const best = gd.map((d) => d.salesStatus).sort((a, b) => (SR[b] ?? 0) - (SR[a] ?? 0))[0] || "Not started";
    const liveLabel = gd.map((d) => d.liveStatus).sort((a, b) => (LR[b] ?? 0) - (LR[a] ?? 0))[0] || "Not live";
    return { groupName: g, share: s?.shareMid ?? null, inSet: !!s?.inSet, brands: s?.brands || "", signed, live, deals: gd, best, liveLabel };
  }).sort((a, b) => (b.share ?? -1) - (a.share ?? -1) || a.groupName.localeCompare(b.groupName));
}

export function coverage(m: Market, deals: Deal[], shares: Share[], asOf: string): Coverage {
  const md = deals.filter((d) => d.market === m.name);
  const ms = shares.filter((s) => s.market === m.name);
  const byG = (pred: (d: Deal) => boolean) => new Set(md.filter(pred).map((d) => d.groupName));
  const sg = byG((d) => { const x = signedOn(d).date; return !!x && x <= asOf; });
  const lg = byG((d) => { const x = liveOn(d); return !!x && x <= asOf; });
  const pg = byG((d) => { const x = projectedLiveOn(d); return !!x && x <= asOf; });
  const set = ms.filter((s) => s.inSet);
  const base = { setTotal: set.length, setSigned: set.filter((s) => sg.has(s.groupName)).length, setLive: set.filter((s) => lg.has(s.groupName)).length, listed: ms.reduce((a, s) => a + (s.shareMid || 0), 0) / 100 };
  if (m.basis === "share") {
    const sum = (g: Set<string>) => ms.filter((s) => g.has(s.groupName)).reduce((a, s) => a + (s.shareMid || 0), 0) / 100;
    return { basis: "share", signed: sum(sg), live: sum(lg), projected: sum(pg), ...base };
  }
  if (m.basis === "count" && set.length) {
    const c = (g: Set<string>) => set.filter((s) => g.has(s.groupName)).length / set.length;
    return { basis: "count", signed: c(sg), live: c(lg), projected: c(pg), ...base };
  }
  return { basis: "none", signed: null, live: null, projected: null, ...base };
}

export function statusOf(m: Market, c: Coverage): { label: string; tone: "good" | "warn" | "bad" | "muted" | "risk" } {
  if (m.paused) return { label: "Paused", tone: "muted" };
  if (m.restricted) return { label: "Restricted: not counted", tone: "risk" };
  if (c.basis === "none") return { label: "No share basis", tone: "muted" };
  if ((c.live ?? 0) >= m.target - 1e-9) return { label: "At target live", tone: "good" };
  if ((c.signed ?? 0) >= m.target - 1e-9) return { label: "Signed to target", tone: "warn" };
  return { label: "Below target", tone: "bad" };
}

/** Cheapest path to target: unsigned in-share groups by share, cumulative from current signed coverage. */
export function pathToTarget(m: Market, groups: GroupState[], from: number) {
  const out: { g: GroupState; cum: number }[] = []; let cum = from;
  for (const g of groups.filter((x) => !x.signed && (x.share ?? 0) > 0)) { if (cum >= m.target - 1e-9) break; cum += (g.share || 0) / 100; out.push({ g, cum }); }
  return out;
}

export type Issue = { dealId?: number; market: string; operator: string; kind: string; detail: string };
export function checks(deals: Deal[], shares: Share[], markets: Market[], today: string): Issue[] {
  const out: Issue[] = []; const focus = new Set(markets.filter((m) => m.focus && !m.paused).map((m) => m.name));
  for (const d of deals) {
    if (!focus.has(d.market)) continue;
    const base = { dealId: d.id, market: d.market, operator: d.operator };
    if (d.salesStatus === "Signed" && !d.dateSigned) out.push({ ...base, kind: "Missing date", detail: "Signed with no signed date; history uses an estimate" });
    if (d.salesStatus === "Signed" && d.liveStatus !== "Live" && !d.goLiveEta) out.push({ ...base, kind: "Missing ETA", detail: "Signed but no go-live ETA" });
    if (d.liveStatus === "Live" && d.salesStatus !== "Signed") out.push({ ...base, kind: "Conflict", detail: `Live but sales status is ${d.salesStatus}` });
    if (d.liveStatus === "Live" && !d.goLiveDate) out.push({ ...base, kind: "Missing date", detail: "Live with no go-live date" });
    if (d.workOrder === "Yes" && d.salesStatus !== "Signed") out.push({ ...base, kind: "Conflict", detail: `Work order Yes but status ${d.salesStatus}` });
    if (d.salesStatus === "Signed" && d.liveStatus !== "Live" && d.goLiveEta && monthEnd(d.goLiveEta) < today) out.push({ ...base, kind: "Overdue", detail: `Go-live ETA ${d.goLiveEta} has passed` });
    if (d.liveStatus === "Live" && d.goLiveEta && d.goLiveDate && d.goLiveEta > d.goLiveDate.slice(0, 7)) out.push({ ...base, kind: "Conflict", detail: `Went live ${d.goLiveDate} but ETA says ${d.goLiveEta}` });
    if (/US-wide/.test(d.notes)) out.push({ ...base, kind: "Confirm", detail: "US-wide contract; confirm this state is covered" });
  }
  for (const s of shares) if (s.inSet && focus.has(s.market) && !deals.some((d) => d.market === s.market && d.groupName === s.groupName && d.source !== "Coverage research"))
    out.push({ market: s.market, operator: s.groupName, kind: "Not in pipeline", detail: "In the 80% set but not yet in the sales pipeline", dealId: deals.find((d) => d.market === s.market && d.groupName === s.groupName)?.id });
  return out;
}
