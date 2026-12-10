import { useMemo, useState } from "react";
import { Link, useRoute, useLocation } from "wouter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useData, marketRows, REGION_ORDER, pct, fmtDate, Chip, StatusPill } from "@/lib/data";
import { CoverageBar, TrendChart } from "@/components/viz";
import { DealDetails } from "@/components/deal-details";
import { Skeleton } from "@/components/ui/skeleton";
import { groupsFor, pathToTarget, todayISO } from "@shared/coverage";
import type { Deal } from "@shared/schema";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Markets() {
  const [, params] = useRoute("/markets/:name");
  const { data, isLoading } = useData();
  const [, setLoc] = useLocation();
  const [edit, setEdit] = useState<Deal | null>(null);
  const [open, setOpen] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const today = todayISO();
  const rows = useMemo(() => (data ? marketRows(data, today) : []), [data, today]);
  if (isLoading || !data) return <Skeleton className="h-[600px]" />;
  const name = params?.name ? decodeURIComponent(params.name) : "Ontario";
  const r = rows.find((x) => x.m.name === name) || rows[0];
  const { m, c, s } = r;
  const groups = groupsFor(m.name, data.deals, data.shares, today);
  const path = c.signed != null && m.basis === "share" ? pathToTarget(m, groups, c.signed) : [];
  const nextIds = new Set(path.map((p) => p.g.groupName));
  const openDeal = (d: Deal | null) => { if (d) { setEdit(d); setOpen(true); } };
  const others = rows.filter((x) => !x.m.focus);
  const dealCount = data.deals.filter((d) => d.market === m.name).length;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <div className="lg:hidden">
        <Select value={m.name} onValueChange={(v) => setLoc(`/markets/${encodeURIComponent(v)}`)}>
          <SelectTrigger className="h-10" data-testid="select-market-mobile"><SelectValue /></SelectTrigger>
          <SelectContent>{rows.map((x) => <SelectItem key={x.m.name} value={x.m.name}>{x.m.name}{x.m.focus ? ` · ${pct(x.c.live)} live` : ""}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <nav className="hidden lg:block rounded-lg border bg-card p-2 text-sm lg:sticky lg:top-[72px] lg:self-start lg:max-h-[calc(100dvh-96px)] lg:overflow-y-auto overscroll-contain" aria-label="Markets">
        {REGION_ORDER.filter((rg) => rows.some((x) => x.m.focus && x.m.region === rg)).map((rg) => (
          <div key={rg} className="mb-2">
            <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{rg}</div>
            {rows.filter((x) => x.m.focus && x.m.region === rg).map((x) => (
              <Link key={x.m.name} href={`/markets/${encodeURIComponent(x.m.name)}`} data-testid={`nav-market-${x.m.name}`}
                className={cn("flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover-elevate", x.m.name === m.name && "bg-accent font-medium")}>
                <span className="min-w-0 truncate">{x.m.name}</span><span className="num text-[11px] text-muted-foreground">{pct(x.c.live)}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className="grid gap-5 min-w-0">
        <section className="rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-bold" data-testid="text-market-name">{m.name}</h2><StatusPill tone={s.tone} label={s.label} /></div>
              <p className="mt-1 text-xs text-muted-foreground">{m.region}{m.type ? ` · ${m.type}` : ""}{m.confidence ? ` · share confidence ${m.confidence.toLowerCase()}` : ""}</p>
              {m.access && <p className="mt-1 max-w-[70ch] text-xs text-muted-foreground">Access: {m.access}</p>}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[["Signed", pct(c.signed)], ["Live", pct(c.live)], ["Projected live by Dec 27", pct(c.basis === "none" ? null : (rowsProjected(m, data)))], ["Gap to 80% (live)", c.live == null ? "–" : pct(Math.max(0, m.target - c.live))]].map(([l, v]) => (
              <div key={l} className="rounded-md bg-muted/50 px-3 py-2"><div className="text-[11px] text-muted-foreground">{l}</div><div className="num text-lg font-bold">{v}</div></div>
            ))}
          </div>
          <div className="mt-4"><CoverageBar signed={c.signed} live={c.live} target={m.target} /></div>
          {c.basis === "count" && <p className="mt-2 text-xs text-muted-foreground">No defensible share split here, so coverage is the share of the target set: {c.setSigned} of {c.setTotal} signed, {c.setLive} live.</p>}
          {c.basis === "none" && <p className="mt-2 text-xs text-muted-foreground">No market share research for this market yet. Deals are tracked; coverage is not calculated.</p>}
          {m.restricted && <p className="mt-2 text-xs text-[hsl(var(--chart-5))]">Online casino is not legal here. Live deals are tracked but not counted toward the portfolio.</p>}
        </section>

        {c.basis !== "none" && (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <section className="rounded-lg border bg-card p-4 min-w-0"><h3 className="mb-2 text-sm font-semibold">Signed and live, month by month</h3><TrendChart m={m} data={data} /></section>
            <section className="rounded-lg border bg-card min-w-0">
              <h3 className="border-b px-4 py-3 text-sm font-semibold">Fastest path to {Math.round(m.target * 100)}% signed</h3>
              {path.length ? (
                <ol className="divide-y text-sm">
                  {path.map(({ g, cum }, i) => (
                    <li key={g.groupName} className="flex items-center justify-between gap-3 px-4 py-2" data-testid={`path-${i}`}>
                      <div className="min-w-0"><div className="font-medium">{i + 1}. {g.groupName}</div><div className="mt-0.5"><Chip kind="sales" value={g.best} /></div></div>
                      <div className="num shrink-0 text-right text-xs"><div>+{g.share}%</div><div className="text-muted-foreground">→ {pct(cum)}</div></div>
                    </li>
                  ))}
                </ol>
              ) : <p className="px-4 py-3 text-xs text-muted-foreground">{m.basis === "share" ? "Signed coverage is at or above target. Focus on getting signed deals live." : "Path is by count: sign the remaining groups in the target set below."}</p>}
            </section>
          </div>
        )}

        <section className="rounded-lg border bg-card min-w-0">
          <div className="flex items-center justify-between border-b px-4 py-3"><h3 className="text-sm font-semibold">Operator groups</h3><span className="text-xs text-muted-foreground">{groups.length} groups · {dealCount} deals</span></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground"><tr className="border-b"><th className="px-4 py-2 text-left font-medium">Group</th><th className="px-2 py-2 text-right font-medium">Share</th><th className="px-2 py-2 text-center font-medium">80% set</th><th className="px-2 py-2 text-left font-medium">Sales</th><th className="px-2 py-2 text-left font-medium">Live</th><th className="px-4 py-2 text-left font-medium">Dates</th></tr></thead>
              <tbody>
                {groups.map((g) => {
                  const single = g.deals.length === 1 ? g.deals[0] : null; const ex = expanded[g.groupName];
                  const live = g.deals.find((d) => d.liveStatus === "Live");
                  const eta = g.deals.map((d) => d.goLiveEta).filter(Boolean).sort()[0];
                  return [
                    <tr key={g.groupName} className={cn("border-b hover:bg-muted/40", g.deals.length && "cursor-pointer", nextIds.has(g.groupName) && "bg-[hsl(var(--chart-3)/0.07)]")} data-testid={`row-group-${g.groupName}`}
                      onClick={() => (single ? openDeal(single) : g.deals.length ? setExpanded({ ...expanded, [g.groupName]: !ex }) : null)}>
                      <td className="px-4 py-2"><div className="flex items-center gap-1 font-medium">{g.deals.length > 1 && (ex ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />)}{g.groupName}</div>
                        <div className="text-[11px] text-muted-foreground">{g.deals.length > 1 ? `${g.deals.length} deals: ${g.deals.map((d) => d.operator).join(", ")}` : g.brands || (single && single.operator !== g.groupName ? single.operator : "")}</div></td>
                      <td className="num px-2 py-2 text-right">{g.share == null ? "–" : `${g.share}%`}</td>
                      <td className="px-2 py-2 text-center text-xs">{g.inSet ? "Yes" : ""}</td>
                      <td className="px-2 py-2"><Chip kind="sales" value={g.best} /></td>
                      <td className="px-2 py-2"><Chip kind="live" value={g.liveLabel} /></td>
                      <td className="num px-4 py-2 text-xs text-muted-foreground whitespace-nowrap">{live ? `Live ${fmtDate(live.goLiveDate)}` : eta ? `ETA ${eta}` : ""}</td>
                    </tr>,
                    ex && g.deals.map((d) => (
                      <tr key={d.id} className="border-b bg-muted/30 hover:bg-muted/60 cursor-pointer" onClick={() => openDeal(d)} data-testid={`row-deal-${d.id}`}>
                        <td className="py-1.5 pl-10 pr-4 text-sm">{d.operator}</td><td /><td /><td className="px-2"><Chip kind="sales" value={d.salesStatus} /></td><td className="px-2"><Chip kind="live" value={d.liveStatus} /></td>
                        <td className="num px-4 text-xs text-muted-foreground">{d.goLiveDate ? `Live ${fmtDate(d.goLiveDate)}` : d.goLiveEta ? `ETA ${d.goLiveEta}` : ""}</td>
                      </tr>
                    )),
                  ];
                })}
              </tbody>
            </table>
          </div>
          {path.length > 0 && <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">Highlighted rows are the fastest path to target. Click a row for the deal details.</p>}
        </section>
      </div>
      <DealDetails deal={edit} open={open} onOpenChange={setOpen} />
    </div>
  );
}

import { coverage } from "@shared/coverage";
import type { Market } from "@shared/schema";
import type { Data } from "@/lib/data";
function rowsProjected(m: Market, data: Data) { return coverage(m, data.deals, data.shares, "2027-12-31").projected; }
