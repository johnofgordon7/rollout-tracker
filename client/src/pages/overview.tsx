import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useData, marketRows, REGION_ORDER, pct, fmtDate, Chip, StatusPill } from "@/lib/data";
import { CoverageBar, Sparkline, TrendChart } from "@/components/viz";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { todayISO, monthEnd, signedOn } from "@shared/coverage";
import { ArrowUpRight } from "lucide-react";

function Kpi({ label, value, sub, testid }: { label: string; value: string | number; sub?: string; testid: string }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-3 min-w-0">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="num mt-1 text-xl font-bold" data-testid={testid}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}
const FIELD: Record<string, string> = { salesStatus: "Sales", liveStatus: "Live", goLiveDate: "Go-live date", goLiveEta: "ETA", dateSigned: "Signed date", workOrder: "Work order", created: "Added", deleted: "Deleted" };

export default function Overview() {
  const { data, isLoading } = useData();
  const [sel, setSel] = useState("Ontario");
  const today = todayISO();
  const rows = useMemo(() => (data ? marketRows(data, today) : []), [data, today]);
  if (isLoading || !data) return <div className="grid gap-4"><Skeleton className="h-20" /><Skeleton className="h-96" /></div>;
  const focus = rows.filter((r) => r.m.focus);
  const counted = focus.filter((r) => !r.m.restricted && !r.m.paused && r.c.basis !== "none");
  const focusNames = new Set(focus.map((r) => r.m.name));
  const fd = data.deals.filter((d) => focusNames.has(d.market));
  const in90 = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  const upcoming = fd.filter((d) => d.salesStatus === "Signed" && d.liveStatus !== "Live" && d.goLiveEta && monthEnd(d.goLiveEta) >= today.slice(0, 8) + "01").sort((a, b) => (a.goLiveEta! < b.goLiveEta! ? -1 : 1));
  const due90 = upcoming.filter((d) => monthEnd(d.goLiveEta!) <= monthEnd(in90.slice(0, 7))).length;
  const selM = data.markets.find((m) => m.name === sel)!;
  const estSigned = fd.filter((d) => signedOn(d).estimated).length;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi label="Markets at 80% live" value={`${counted.filter((r) => r.s.tone === "good").length} / ${counted.length}`} sub="Share-weighted, legal markets" testid="kpi-at-target" />
        <Kpi label="Markets signed to 80%" value={counted.filter((r) => (r.c.signed ?? 0) >= r.m.target - 1e-9).length} sub="Signed, not necessarily live" testid="kpi-signed-target" />
        <Kpi label="Signed deals" value={fd.filter((d) => d.salesStatus === "Signed").length} sub={`${fd.filter((d) => d.salesStatus === "Contract sent").length} awaiting work order`} testid="kpi-signed" />
        <Kpi label="Live deals" value={fd.filter((d) => d.liveStatus === "Live").length} sub="Operator-market launches" testid="kpi-live" />
        <Kpi label="Go-lives due in 90 days" value={due90} sub="From signed ETAs" testid="kpi-due" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="rounded-lg border bg-card min-w-0" aria-labelledby="h-cov">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h2 id="h-cov" className="text-sm font-semibold">Coverage by region</h2>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm bg-[hsl(var(--chart-1)/0.6)] dark:bg-[hsl(var(--chart-1)/0.85)]" />Signed</span>
              <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm bg-[hsl(var(--chart-2))]" />Live</span>
              <span className="inline-flex items-center gap-1"><i className="inline-block h-3 w-[2px] bg-foreground/70" />80%</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr className="border-b"><th className="px-4 py-2 text-left font-medium">Market</th><th className="px-2 py-2 text-right font-medium">Signed</th><th className="px-2 py-2 text-right font-medium">Live</th><th className="px-3 py-2 text-left font-medium w-[26%] min-w-[120px]">Against 80%</th><th className="px-2 py-2 text-left font-medium hidden md:table-cell w-[18%]">Jul 25 to Jun 27</th><th className="px-4 py-2 text-left font-medium">Status</th></tr>
              </thead>
              {REGION_ORDER.filter((r) => focus.some((x) => x.m.region === r)).map((region) => (
                <tbody key={region}>
                  <tr><td colSpan={6} className="bg-muted/50 px-4 py-1.5 text-xs font-semibold">{region}</td></tr>
                  {focus.filter((x) => x.m.region === region).map(({ m, c, s }) => (
                    <tr key={m.name} className="border-b last:border-0 hover:bg-muted/40" data-testid={`row-market-${m.name}`}>
                      <td className="px-4 py-2"><Link href={`/markets/${encodeURIComponent(m.name)}`} className="font-medium hover:underline" data-testid={`link-market-${m.name}`}>{m.name}</Link>
                        <div className="text-[11px] text-muted-foreground">{c.basis === "count" ? `${c.setSigned}/${c.setTotal} signed, ${c.setLive} live (by count)` : m.type}</div></td>
                      <td className="num px-2 py-2 text-right">{pct(c.signed)}</td>
                      <td className="num px-2 py-2 text-right font-semibold">{pct(c.live)}</td>
                      <td className="px-3 py-2"><CoverageBar signed={c.signed} live={c.live} projected={null} target={m.target} /></td>
                      <td className="px-2 py-1 hidden md:table-cell"><Sparkline m={m} data={data} /></td>
                      <td className="px-4 py-2"><StatusPill tone={s.tone} label={s.label} /></td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          <p className="border-t px-4 py-2.5 text-[11px] text-muted-foreground">Shares are mid estimates from the Dec 2026 research. {estSigned} signed deals have no signed date, so history places them at Dec 2026 or their go-live date. Add the real dates in the spreadsheet to sharpen the month-by-month view.</p>
        </section>

        <div className="grid gap-5 content-start min-w-0">
          <section className="rounded-lg border bg-card p-4" aria-labelledby="h-trend">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 id="h-trend" className="text-sm font-semibold">Month by month</h2>
              <Select value={sel} onValueChange={setSel}>
                <SelectTrigger className="h-8 w-[190px]" data-testid="select-trend-market"><SelectValue /></SelectTrigger>
                <SelectContent>{counted.concat(focus.filter((r) => r.m.restricted)).map((r) => <SelectItem key={r.m.name} value={r.m.name}>{r.m.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {selM && <TrendChart m={selM} data={data} height={240} />}
          </section>

          <section className="rounded-lg border bg-card" aria-labelledby="h-up">
            <h2 id="h-up" className="border-b px-4 py-3 text-sm font-semibold">Next go-lives</h2>
            <ul className="divide-y text-sm">
              {upcoming.slice(0, 8).map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-2"><div className="min-w-0"><div className="font-medium">{d.operator}</div><div className="text-[11px] text-muted-foreground">{d.market}{d.integration ? ` · ${d.integration}` : ""}</div></div><span className="num shrink-0 text-xs">{d.goLiveEta}</span></li>
              ))}
              {!upcoming.length && <li className="px-4 py-3 text-xs text-muted-foreground">No future ETAs set.</li>}
            </ul>
          </section>

          <section className="rounded-lg border bg-card" aria-labelledby="h-log">
            <h2 id="h-log" className="border-b px-4 py-3 text-sm font-semibold">Recent changes</h2>
            <ul className="divide-y text-sm">
              {data.events.slice(0, 8).map((e) => (
                <li key={e.id} className="px-4 py-2"><div className="flex items-center justify-between gap-2"><span className="font-medium min-w-0 [overflow-wrap:anywhere]">{e.label}</span><span className="shrink-0 text-[11px] text-muted-foreground">{fmtDate(e.at.slice(0, 10))}</span></div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">{FIELD[e.field] || e.field}: {e.field === "salesStatus" || e.field === "liveStatus" ? <><Chip kind={e.field === "salesStatus" ? "sales" : "live"} value={e.oldValue || "–"} /><ArrowUpRight className="h-3 w-3" /><Chip kind={e.field === "salesStatus" ? "sales" : "live"} value={e.newValue || "–"} /></> : <span className="num">{e.oldValue || "–"} → {e.newValue || "–"}</span>}</div></li>
              ))}
              {!data.events.length && <li className="px-4 py-3 text-xs text-muted-foreground">No changes logged yet. Each spreadsheet sync logs what changed, with the date.</li>}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
