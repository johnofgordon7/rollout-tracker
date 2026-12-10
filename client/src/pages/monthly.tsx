import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useData, REGION_ORDER } from "@/lib/data";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { coverage, monthEnd, monthsBetween, fmtMonth, todayISO, signedOn, liveOn } from "@shared/coverage";
import { cn } from "@/lib/utils";

type Mode = "live" | "signed" | "projected";
export default function Monthly() {
  const { data, isLoading } = useData();
  const [mode, setMode] = useState<Mode>("live");
  const [span, setSpan] = useState("2026");
  const now = todayISO().slice(0, 7);
  const months = span === "2025" ? monthsBetween("2025-01", "2025-12") : span === "2026" ? monthsBetween("2026-01", "2026-12") : monthsBetween("2027-01", "2027-12");
  const grid = useMemo(() => {
    if (!data) return [];
    return data.markets.filter((m) => m.focus && m.basis !== "none" && !m.paused).map((m) => ({
      m, cells: months.map((ym) => {
        const c = coverage(m, data.deals, data.shares, monthEnd(ym));
        const future = ym > now;
        const v = mode === "projected" ? c.projected : future ? null : mode === "live" ? c.live : c.signed;
        return { ym, v };
      }),
    }));
  }, [data, mode, span]);
  const activity = useMemo(() => {
    if (!data) return [];
    const focus = new Set(data.markets.filter((m) => m.focus && !m.paused).map((m) => m.name));
    const reg = Object.fromEntries(data.markets.map((m) => [m.name, m.region]));
    return months.map((ym) => {
      const sg = data.deals.filter((d) => focus.has(d.market) && signedOn(d).date?.slice(0, 7) === ym);
      const lv = data.deals.filter((d) => focus.has(d.market) && liveOn(d)?.slice(0, 7) === ym);
      const due = data.deals.filter((d) => focus.has(d.market) && d.salesStatus === "Signed" && d.liveStatus !== "Live" && d.goLiveEta === ym);
      const by = (arr: typeof sg) => REGION_ORDER.map((r) => arr.filter((d) => reg[d.market] === r).length);
      return { ym, signed: sg.length, est: sg.filter((d) => signedOn(d).estimated).length, live: lv.length, due: due.length, liveNames: lv.map((d) => `${d.operator} (${d.market})`), byLive: by(lv), bySigned: by(sg) };
    });
  }, [data, span]);
  if (isLoading || !data) return <Skeleton className="h-[600px]" />;
  const shade = (v: number | null, target: number) => {
    const c = mode === "signed" ? "--chart-1" : "--chart-2";
    if (v == null) return "text-muted-foreground/50";
    if (v >= target - 1e-9) return mode === "signed" ? `bg-[hsl(var(--chart-1))] text-[hsl(40_90%_15%)] font-semibold` : "bg-[hsl(var(--chart-2))] text-white font-semibold";
    if (v >= 0.6) return mode === "signed" ? "bg-[hsl(var(--chart-1)/0.55)] text-foreground" : "bg-[hsl(var(--chart-2)/0.55)] text-foreground";
    if (v >= 0.4) return mode === "signed" ? "bg-[hsl(var(--chart-1)/0.35)]" : "bg-[hsl(var(--chart-2)/0.35)]";
    if (v >= 0.2) return mode === "signed" ? "bg-[hsl(var(--chart-1)/0.2)]" : "bg-[hsl(var(--chart-2)/0.2)]";
    if (v > 0) return mode === "signed" ? "bg-[hsl(var(--chart-1)/0.1)]" : "bg-[hsl(var(--chart-2)/0.1)]";
    void c;
    return "";
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as Mode)} className="rounded-md border p-0.5">
          <ToggleGroupItem value="live" className="h-8 px-3 text-xs" data-testid="toggle-live">Live coverage</ToggleGroupItem>
          <ToggleGroupItem value="signed" className="h-8 px-3 text-xs" data-testid="toggle-signed">Signed coverage</ToggleGroupItem>
          <ToggleGroupItem value="projected" className="h-8 px-3 text-xs" data-testid="toggle-projected">Projected live</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="single" value={span} onValueChange={(v) => v && setSpan(v)} className="rounded-md border p-0.5">
          {["2025", "2026", "2027"].map((y) => <ToggleGroupItem key={y} value={y} className="h-8 px-3 text-xs" data-testid={`toggle-year-${y}`}>{y}</ToggleGroupItem>)}
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{mode === "projected" ? "Live today plus signed deals at their ETA month." : `Coverage at each month end. Solid ${mode === "signed" ? "yellow" : "green"} cells are at the 80% target.`}</p>
      </div>

      <section className="rounded-lg border bg-card min-w-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-muted-foreground"><tr className="border-b"><th className="sticky left-0 z-[1] bg-card px-4 py-2 text-left font-medium">Market</th>{months.map((ym) => <th key={ym} className={cn("px-1 py-2 text-center font-medium", ym === now && "text-foreground")}>{fmtMonth(ym)}</th>)}</tr></thead>
            {REGION_ORDER.filter((r) => grid.some((g) => g.m.region === r)).map((region) => (
              <tbody key={region}>
                <tr><td colSpan={months.length + 1} className="sticky left-0 bg-muted/50 px-4 py-1.5 text-xs font-semibold">{region}</td></tr>
                {grid.filter((g) => g.m.region === region).map(({ m, cells }) => (
                  <tr key={m.name} className="border-b last:border-0" data-testid={`row-monthly-${m.name}`}>
                    <td className="sticky left-0 z-[1] bg-card px-4 py-1.5 whitespace-nowrap"><Link href={`/markets/${encodeURIComponent(m.name)}`} className="hover:underline">{m.name}</Link>{m.restricted && <span className="ml-1 text-[10px] text-[hsl(var(--chart-5))]">not counted</span>}</td>
                    {cells.map((c) => <td key={c.ym} className="px-0.5 py-1"><div className={cn("num rounded px-1 py-1 text-center text-xs", shade(c.v, m.target), c.ym === now && "ring-1 ring-foreground/30")}>{c.v == null ? "·" : Math.round(c.v * 100)}</div></td>)}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>

      <section className="rounded-lg border bg-card min-w-0">
        <h2 className="border-b px-4 py-3 text-sm font-semibold">Monthly activity, all markets</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-muted-foreground"><tr className="border-b"><th className="px-4 py-2 text-left font-medium">Month</th><th className="px-2 py-2 text-right font-medium">New signed</th><th className="px-2 py-2 text-right font-medium">New live</th><th className="px-2 py-2 text-right font-medium">ETAs due</th><th className="px-4 py-2 text-left font-medium">Went live</th></tr></thead>
            <tbody>
              {activity.map((a) => (
                <tr key={a.ym} className={cn("border-b last:border-0", a.ym === now && "bg-muted/40")}>
                  <td className="px-4 py-2 font-medium whitespace-nowrap">{fmtMonth(a.ym)}</td>
                  <td className="num px-2 py-2 text-right">{a.signed || "–"}{a.est > 0 && <span className="ml-1 text-[10px] text-muted-foreground" title="Signed date not recorded">({a.est} est.)</span>}</td>
                  <td className="num px-2 py-2 text-right font-semibold">{a.live || "–"}</td>
                  <td className="num px-2 py-2 text-right">{a.ym >= now ? a.due || "–" : "–"}</td>
                  <td className="px-4 py-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{a.liveNames.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">“est.” marks signings with no recorded date, placed at Dec 2026 or their go-live month. Add the signed date in the spreadsheet to correct the history.</p>
      </section>
    </div>
  );
}
