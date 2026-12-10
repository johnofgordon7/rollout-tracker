import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import type { Deal } from "@shared/schema";
import { fmtDate, Chip, pctFmt, effRate } from "@/lib/data";

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><div className="text-[11px] text-muted-foreground">{label}</div><div className="mt-0.5 text-sm [overflow-wrap:anywhere]">{children}</div></div>;
}
function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-lg border p-3 grid gap-3"><div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</div>{children}</div>;
}

/** Read-only view of one deal. Edits happen in the spreadsheet, which is the master. */
export function DealDetails({ deal, open, onOpenChange }: { deal: Deal | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const eff = deal ? effRate(deal) : null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-[520px] overflow-y-auto overscroll-contain" data-testid="sheet-deal">
        {deal && <>
          <SheetHeader>
            <SheetTitle>{deal.operator}</SheetTitle>
            <SheetDescription>{deal.market}{deal.groupName !== deal.operator ? ` · ${deal.groupName}` : ""} · updated {fmtDate(deal.updatedAt?.slice(0, 10))}</SheetDescription>
          </SheetHeader>
          <div className="mt-5 grid gap-4 pb-6">
            <Box title="Signed">
              <div className="grid grid-cols-3 gap-3">
                <F label="Sales status"><Chip kind="sales" value={deal.salesStatus} /></F>
                <F label="Work order">{deal.workOrder || "–"}</F>
                <F label="Date signed"><span className="num">{fmtDate(deal.dateSigned)}</span></F>
              </div>
            </Box>
            <Box title="Live">
              <div className="grid grid-cols-3 gap-3">
                <F label="Live status"><Chip kind="live" value={deal.liveStatus} /></F>
                <F label="Go-live ETA"><span className="num">{deal.goLiveEta || "–"}</span></F>
                <F label="Go-live date"><span className="num">{fmtDate(deal.goLiveDate)}</span></F>
              </div>
            </Box>
            <Box title="Commercials">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <F label="Rev share"><span className="num">{pctFmt(deal.revShare)}</span></F>
                <F label="Tax"><span className="num">{pctFmt(deal.tax)}</span></F>
                <F label="Bonus"><span className="num">{pctFmt(deal.bonus)}</span></F>
                <F label="Platform fee"><span className="num">{pctFmt(deal.platformFee)}</span></F>
              </div>
              <p className="num text-xs text-muted-foreground" data-testid="text-effective">Effective rate {eff == null ? "needs all four inputs" : `${(eff * 100).toFixed(2)}%`} · rev share × (1 − tax − bonus) − platform fee</p>
            </Box>
            <div className="grid grid-cols-3 gap-3 px-1">
              <F label="Integration">{deal.integration || "–"}</F>
              <F label="Owner">{deal.owner || "–"}</F>
              <F label="Source">{deal.source || "–"}</F>
            </div>
            <div className="px-1"><F label="Notes"><span className="whitespace-pre-wrap text-muted-foreground">{deal.notes || "–"}</span></F></div>
            <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">This site is read-only. To change a deal, update Ahmed's Sales Pipeline Tracker, then use Check spreadsheet.</p>
          </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}
