import { useMemo, useState } from "react";
import { useData } from "@/lib/data";
import { DealDetails } from "@/components/deal-details";
import { Skeleton } from "@/components/ui/skeleton";
import { checks, todayISO } from "@shared/coverage";
import type { Deal } from "@shared/schema";
import { cn } from "@/lib/utils";

const ORDER = ["Conflict", "Overdue", "Confirm", "Not in pipeline", "Missing ETA", "Missing date"];
export default function Checks() {
  const { data, isLoading } = useData();
  const [edit, setEdit] = useState<Deal | null>(null); const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<string | null>(null);
  const issues = useMemo(() => (data ? checks(data.deals, data.shares, data.markets, todayISO()) : []), [data]);
  if (isLoading || !data) return <Skeleton className="h-[500px]" />;
  const kinds = ORDER.filter((k) => issues.some((i) => i.kind === k));
  const shown = issues.filter((i) => !kind || i.kind === kind).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.market.localeCompare(b.market));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setKind(null)} className={cn("rounded-md border px-3 py-1.5 text-xs", !kind && "bg-accent font-medium")} data-testid="filter-all">All ({issues.length})</button>
        {kinds.map((k) => <button key={k} onClick={() => setKind(k)} className={cn("rounded-md border px-3 py-1.5 text-xs", kind === k && "bg-accent font-medium")} data-testid={`filter-${k}`}>{k} ({issues.filter((i) => i.kind === k).length})</button>)}
      </div>
      <section className="rounded-lg border bg-card">
        <ul className="divide-y text-sm">
          {shown.map((i, n) => (
            <li key={n} className={cn("flex flex-wrap items-center justify-between gap-2 px-4 py-2.5", i.dealId && "cursor-pointer hover:bg-muted/40")} onClick={() => { const d = data.deals.find((x) => x.id === i.dealId); if (d) { setEdit(d); setOpen(true); } }} data-testid={`row-check-${n}`}>
              <div className="min-w-0"><span className="font-medium">{i.operator}</span><span className="text-muted-foreground"> · {i.market}</span><div className="text-xs text-muted-foreground">{i.detail}</div></div>
              <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-medium", i.kind === "Conflict" || i.kind === "Overdue" ? "bg-[hsl(var(--chart-5)/0.1)] text-[hsl(var(--chart-5))]" : "bg-muted text-muted-foreground")}>{i.kind}</span>
            </li>
          ))}
          {!shown.length && <li className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing to check.</li>}
        </ul>
      </section>
      <DealDetails deal={edit} open={open} onOpenChange={setOpen} />
    </div>
  );
}
