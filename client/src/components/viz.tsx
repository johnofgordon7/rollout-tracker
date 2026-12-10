import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, CartesianGrid, Legend } from "recharts";
import type { Market } from "@shared/schema";
import { coverage, monthEnd, monthsBetween, fmtMonth, todayISO } from "@shared/coverage";
import type { Data } from "@/lib/data";
import { pct } from "@/lib/data";

export function CoverageBar({ signed, live, target, projected, compact }: { signed: number | null; live: number | null; target: number; projected?: number | null; compact?: boolean }) {
  if (signed == null) return <div className="h-2 w-full rounded-full bg-muted" aria-label="No share basis" />;
  const w = (v: number) => `${Math.min(100, v * 100)}%`;
  return (
    <div className={compact ? "relative h-2 w-full" : "relative h-2.5 w-full"} role="img" aria-label={`Signed ${pct(signed)}, live ${pct(live)}, target ${pct(target)}`}>
      <div className="absolute inset-0 rounded-full bg-muted" />
      {projected != null && projected > (live ?? 0) && <div className="absolute inset-y-0 left-0 rounded-full border border-dashed border-[hsl(var(--chart-2)/0.7)]" style={{ width: w(projected) }} />}
      <div className="absolute inset-y-0 left-0 rounded-full bg-[hsl(var(--chart-1)/0.6)] dark:bg-[hsl(var(--chart-1)/0.85)]" style={{ width: w(signed) }} />
      <div className="absolute inset-y-0 left-0 rounded-full bg-[hsl(var(--chart-2))]" style={{ width: w(live ?? 0) }} />
      <div className="absolute -top-1 -bottom-1 w-[2px] rounded bg-foreground/70" style={{ left: w(target) }} />
    </div>
  );
}

export const RANGE = { from: "2025-07", to: "2027-12" };
export function series(m: Market, data: Data, from = RANGE.from, to = RANGE.to) {
  const now = todayISO().slice(0, 7);
  return monthsBetween(from, to).map((ym) => {
    const end = monthEnd(ym); const c = coverage(m, data.deals, data.shares, end); const past = ym <= now;
    return { ym, label: fmtMonth(ym), signed: past && c.signed != null ? c.signed * 100 : null, live: past && c.live != null ? c.live * 100 : null, projected: ym >= now && c.projected != null ? c.projected * 100 : null, signedAhead: ym >= now && c.signed != null ? c.signed * 100 : null };
  });
}

export function Sparkline({ m, data }: { m: Market; data: Data }) {
  const s = series(m, data, "2025-07", "2027-06");
  if (s.every((p) => p.signed == null)) return <div className="h-8 w-full" />;
  return (
    <div className="h-8 w-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={s} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <YAxis domain={[0, 100]} hide />
          <ReferenceLine y={m.target * 100} stroke="hsl(var(--foreground))" strokeOpacity={0.25} strokeDasharray="2 2" />
          <Line dataKey="signed" stroke="hsl(var(--chart-1))" strokeWidth={2} dot={false} isAnimationActive={false} type="stepAfter" />
          <Line dataKey="live" stroke="hsl(var(--chart-2))" strokeWidth={2} dot={false} isAnimationActive={false} type="stepAfter" />
          <Line dataKey="signedAhead" stroke="hsl(var(--chart-1))" strokeWidth={1.5} strokeDasharray="3 2" dot={false} isAnimationActive={false} type="stepAfter" />
          <Line dataKey="projected" stroke="hsl(var(--chart-2))" strokeWidth={1.5} strokeDasharray="3 2" dot={false} isAnimationActive={false} type="stepAfter" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendChart({ m, data, height = 260 }: { m: Market; data: Data; height?: number }) {
  const s = series(m, data); const now = todayISO().slice(0, 7);
  const tip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-sm">
        <div className="mb-1 font-medium">{label}</div>
        {payload.filter((p: any) => p.value != null).map((p: any) => <div key={p.dataKey} className="num flex justify-between gap-4"><span style={{ color: p.color }}>{p.name}</span><span>{p.value.toFixed(0)}%</span></div>)}
      </div>
    );
  };
  return (
    <div style={{ height }} data-testid="chart-trend">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={s} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
          <YAxis domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} />
          <Tooltip content={tip} />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
          <ReferenceLine y={m.target * 100} stroke="hsl(var(--foreground))" strokeOpacity={0.45} strokeDasharray="4 3" label={{ value: `${Math.round(m.target * 100)}% target`, position: "insideTopLeft", fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
          <ReferenceLine x={s.find((p) => p.ym === now)?.label} stroke="hsl(var(--muted-foreground))" strokeOpacity={0.5} label={{ value: "Today", position: "insideTopRight", fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
          <Line name="Signed" dataKey="signed" stroke="hsl(var(--chart-1))" strokeWidth={2} dot={false} type="stepAfter" isAnimationActive={false} />
          <Line name="Live" dataKey="live" stroke="hsl(var(--chart-2))" strokeWidth={2.5} dot={false} type="stepAfter" isAnimationActive={false} />
          <Line name="Signed (held)" dataKey="signedAhead" stroke="hsl(var(--chart-1))" strokeWidth={1.5} strokeDasharray="5 4" dot={false} type="stepAfter" isAnimationActive={false} legendType="none" />
          <Line name="Projected live (from ETAs)" dataKey="projected" stroke="hsl(var(--chart-2))" strokeWidth={2} strokeDasharray="5 4" dot={false} type="stepAfter" isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
