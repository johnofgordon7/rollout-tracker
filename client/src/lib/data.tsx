import type { Deal, Share, Market, Event } from "@shared/schema";
import { coverage, statusOf, todayISO } from "@shared/coverage";
import { useDataset } from "@/lib/store";
import { cn } from "@/lib/utils";

export type Data = { deals: Deal[]; shares: Share[]; markets: Market[]; events: Event[] };
export const REGION_ORDER = ["US", "Canada", "UK & Ireland", "Africa", "Europe", "LatAm", "Asia-Pacific", "Other"];

/** Read-only data for every page: the published snapshot, or this browser's latest spreadsheet check. */
export function useData(): { data: Data | undefined; isLoading: boolean } {
  const { data, isLoading } = useDataset();
  return { data, isLoading };
}

export const pctFmt = (v: number | null | undefined) => (v == null ? "–" : `${+(v * 100).toFixed(3)}%`);
export const effRate = (d: Deal) => (d.revShare != null && d.tax != null && d.bonus != null && d.platformFee != null ? d.revShare * (1 - d.tax - d.bonus) - d.platformFee : null);

export function marketRows(data: Data, asOf = todayISO()) {
  return data.markets.map((m) => { const c = coverage(m, data.deals, data.shares, asOf); return { m, c, s: statusOf(m, c) }; });
}

export const pct = (v: number | null | undefined, d = 0) => (v == null ? "–" : `${(v * 100).toFixed(d)}%`);
export const fmtDate = (s?: string | null) => (s ? new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "–");

const SALES_TONE: Record<string, string> = {
  "Signed": "bg-[hsl(var(--chart-1)/0.18)] text-[hsl(40_90%_28%)] dark:text-[hsl(var(--chart-1))] border-[hsl(var(--chart-1)/0.45)]",
  "Contract sent": "bg-[hsl(212_75%_50%/0.12)] text-[hsl(212_75%_42%)] dark:text-[hsl(212_80%_66%)] border-[hsl(212_75%_50%/0.3)]",
  "In discussion": "bg-[hsl(var(--chart-4)/0.12)] text-[hsl(var(--chart-4))] border-[hsl(var(--chart-4)/0.3)]",
};
const LIVE_TONE: Record<string, string> = {
  "Live": "bg-[hsl(var(--chart-2)/0.14)] text-[hsl(var(--chart-2))] border-[hsl(var(--chart-2)/0.35)]",
  "Integrating": "bg-[hsl(var(--chart-2)/0.06)] text-[hsl(var(--chart-2))] border-dashed border-[hsl(var(--chart-2)/0.45)]",
  "In certification": "bg-[hsl(var(--chart-2)/0.06)] text-[hsl(var(--chart-2))] border-dashed border-[hsl(var(--chart-2)/0.45)]",
  "Paused": "bg-[hsl(var(--chart-5)/0.1)] text-[hsl(var(--chart-5))] border-[hsl(var(--chart-5)/0.3)]",
  "Removed": "bg-[hsl(var(--chart-5)/0.1)] text-[hsl(var(--chart-5))] border-[hsl(var(--chart-5)/0.3)]",
};
export function Chip({ kind, value, className }: { kind: "sales" | "live"; value: string; className?: string }) {
  const tone = (kind === "sales" ? SALES_TONE : LIVE_TONE)[value] || "bg-muted text-muted-foreground border-transparent";
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-4", tone, className)}>{value}</span>;
}
export function StatusPill({ tone, label }: { tone: string; label: string }) {
  const t: Record<string, string> = {
    good: "text-[hsl(var(--chart-2))] bg-[hsl(var(--chart-2)/0.12)]",
    warn: "text-[hsl(38_80%_32%)] dark:text-[hsl(var(--chart-3))] bg-[hsl(var(--chart-3)/0.15)]",
    bad: "text-muted-foreground bg-muted",
    risk: "text-[hsl(var(--chart-5))] bg-[hsl(var(--chart-5)/0.1)]",
    muted: "text-muted-foreground bg-muted",
  };
  return <span className={cn("inline-flex whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium", t[tone])}>{label}</span>;
}
