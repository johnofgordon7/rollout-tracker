import type { Snapshot } from "@shared/schema";

export type Confirmed = { operator: string; market: string; liveStatus?: string; salesStatus?: string; goLiveDate?: string; note?: string };
const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

export async function loadConfirmed(): Promise<Confirmed[]> {
  try { const r = await fetch("./confirmed.json", { cache: "no-cache" }); if (!r.ok) return []; const j = await r.json(); return Array.isArray(j.deals) ? j.deals : []; } catch { return []; }
}

/** Apply management-confirmed statuses on top of a dataset (snapshot or spreadsheet check). */
export function applyConfirmed(s: Snapshot, list: Confirmed[]): Snapshot {
  if (!list.length) return s;
  const deals = s.deals.map((d) => {
    const c = list.find((x) => norm(x.operator) === norm(d.operator) && x.market === d.market);
    if (!c) return d;
    const notes = c.note && !(d.notes || "").includes(c.note) ? [c.note, d.notes].filter(Boolean).join("; ") : d.notes;
    return { ...d, ...(c.salesStatus ? { salesStatus: c.salesStatus } : {}), ...(c.liveStatus ? { liveStatus: c.liveStatus, salesStatus: c.liveStatus === "Live" ? "Signed" : (c.salesStatus ?? d.salesStatus) } : {}),
      ...(c.goLiveDate && !d.goLiveDate ? { goLiveDate: c.goLiveDate } : {}), notes };
  });
  return { ...s, deals };
}
