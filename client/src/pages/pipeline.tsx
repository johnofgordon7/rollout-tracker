import { useMemo, useState } from "react";
import { useData, REGION_ORDER, fmtDate, Chip, effRate } from "@/lib/data";
import { DealDetails } from "@/components/deal-details";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SALES_STATUSES, LIVE_STATUSES } from "@shared/schema";
import type { Deal } from "@shared/schema";
import { Search } from "lucide-react";

const ALL = "__all";
export default function Pipeline() {
  const { data, isLoading } = useData();
  const [q, setQ] = useState(""); const [region, setRegion] = useState(ALL); const [market, setMarket] = useState(ALL);
  const [sales, setSales] = useState(ALL); const [live, setLive] = useState(ALL); const [focusOnly, setFocusOnly] = useState(true); const [hideBlank, setHideBlank] = useState(false);
  const [edit, setEdit] = useState<Deal | null>(null); const [open, setOpen] = useState(false);
  const mk = useMemo(() => Object.fromEntries((data?.markets || []).map((m) => [m.name, m])), [data]);
  const rows = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    return data.deals.filter((d) => {
      const m = mk[d.market]; if (!m) return false;
      if (focusOnly && !m.focus) return false;
      if (region !== ALL && m.region !== region) return false;
      if (market !== ALL && d.market !== market) return false;
      if (sales !== ALL && d.salesStatus !== sales) return false;
      if (live !== ALL && d.liveStatus !== live) return false;
      if (hideBlank && d.salesStatus === "Not started") return false;
      if (s && !(`${d.operator} ${d.groupName} ${d.market} ${d.notes}`.toLowerCase().includes(s))) return false;
      return true;
    }).sort((a, b) => REGION_ORDER.indexOf(mk[a.market].region) - REGION_ORDER.indexOf(mk[b.market].region) || a.market.localeCompare(b.market) || rank(b) - rank(a) || a.operator.localeCompare(b.operator));
  }, [data, q, region, market, sales, live, focusOnly, hideBlank, mk]);
  if (isLoading || !data) return <Skeleton className="h-[600px]" />;
  const marketsList = data.markets.filter((m) => (!focusOnly || m.focus) && (region === ALL || m.region === region)).map((m) => m.name).sort();
  const sel = (v: string, set: (s: string) => void, opts: readonly string[], ph: string, id: string, w = "w-[150px]") => (
    <Select value={v} onValueChange={set}><SelectTrigger className={`h-9 ${w}`} data-testid={id}><SelectValue placeholder={ph} /></SelectTrigger>
      <SelectContent><SelectItem value={ALL}>{ph}</SelectItem>{opts.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent></Select>
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:flex-none sm:w-[260px]"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="h-9 pl-8" placeholder="Search operator, group, notes" value={q} onChange={(e) => setQ(e.target.value)} data-testid="input-search" /></div>
        {sel(region, (v) => { setRegion(v); setMarket(ALL); }, REGION_ORDER, "All regions", "select-region", "w-[140px]")}
        {sel(market, setMarket, marketsList, "All markets", "select-market-filter", "w-[170px]")}
        {sel(sales, setSales, SALES_STATUSES, "Any sales status", "select-sales-filter")}
        {sel(live, setLive, LIVE_STATUSES, "Any live status", "select-live-filter")}
        <div className="flex items-center gap-2 px-1"><Switch id="blank" checked={hideBlank} onCheckedChange={setHideBlank} data-testid="switch-hide-blank" /><Label htmlFor="blank" className="text-xs">Hide not started</Label></div>
      </div>
      <div className="rounded-lg border bg-card">
        <div className="border-b px-4 py-2 text-xs text-muted-foreground" data-testid="text-row-count">{rows.length} deals · {rows.filter((r) => r.salesStatus === "Signed").length} signed · {rows.filter((r) => r.liveStatus === "Live").length} live</div>
        <div className="max-h-[calc(100dvh-230px)] overflow-auto overscroll-contain">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="sticky top-0 z-[1] bg-card text-[11px] uppercase tracking-wide text-muted-foreground shadow-[0_1px_0_hsl(var(--border))]">
              <tr><th className="px-4 py-2 text-left font-medium">Operator</th><th className="px-2 py-2 text-left font-medium">Market</th><th className="px-2 py-2 text-left font-medium">Sales</th><th className="px-2 py-2 text-left font-medium">WO</th><th className="px-2 py-2 text-left font-medium">Signed</th><th className="px-2 py-2 text-left font-medium">Live</th><th className="px-2 py-2 text-left font-medium">ETA</th><th className="px-2 py-2 text-left font-medium">Go-live</th><th className="px-2 py-2 text-right font-medium">Eff. rate</th><th className="px-4 py-2 text-left font-medium w-[30%]">Notes</th></tr>
            </thead>
            <tbody>
              {rows.map((d) => {
                const eff = effRate(d);
                return (
                  <tr key={d.id} className="border-b last:border-0 hover:bg-muted/40 cursor-pointer" onClick={() => { setEdit(d); setOpen(true); }} data-testid={`row-pipeline-${d.id}`}>
                    <td className="px-4 py-2"><div className="font-medium">{d.operator}</div>{d.groupName !== d.operator && <div className="text-[11px] text-muted-foreground">{d.groupName}</div>}</td>
                    <td className="px-2 py-2 text-xs">{d.market}</td>
                    <td className="px-2 py-2"><Chip kind="sales" value={d.salesStatus} /></td>
                    <td className="px-2 py-2 text-xs">{d.workOrder}</td>
                    <td className="num px-2 py-2 text-xs whitespace-nowrap">{fmtDate(d.dateSigned)}</td>
                    <td className="px-2 py-2"><Chip kind="live" value={d.liveStatus} /></td>
                    <td className="num px-2 py-2 text-xs">{d.goLiveEta || "–"}</td>
                    <td className="num px-2 py-2 text-xs whitespace-nowrap">{fmtDate(d.goLiveDate)}</td>
                    <td className="num px-2 py-2 text-right text-xs">{eff == null ? "–" : `${(eff * 100).toFixed(2)}%`}</td>
                    <td className="px-4 py-2 text-xs text-muted-foreground"><span className="line-clamp-2 [overflow-wrap:anywhere]" title={d.notes}>{d.notes}</span></td>
                  </tr>
                );
              })}
              {!rows.length && <tr><td colSpan={10} className="px-4 py-10 text-center text-sm text-muted-foreground">No deals match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <DealDetails deal={edit} open={open} onOpenChange={setOpen} />
    </div>
  );
}
const R: Record<string, number> = { "Signed": 6, "Contract sent": 5, "In discussion": 4, "Not approached": 2, "Not started": 1 };
function rank(d: Deal) { return (d.liveStatus === "Live" ? 10 : 0) + (R[d.salesStatus] ?? 0); }
