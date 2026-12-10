import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Chip, fmtDate, pctFmt } from "@/lib/data";
import { useDataset, clearCheck, type Check } from "@/lib/store";
import { loadConfig, isConfigured, fetchFromSharePoint, prepareAuth, type Config } from "@/lib/graph";
import { runSync } from "@/lib/run-sync";
import { AlertTriangle, CloudDownload, FileUp, Loader2, RotateCcw, ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const LABEL: Record<string, string> = {
  salesStatus: "Sales status", workOrder: "Work order", dateSigned: "Date signed", goLiveEta: "Go-live ETA", goLiveDate: "Go-live date",
  liveStatus: "Live status", integration: "Integration", revShare: "Rev share", tax: "Tax", bonus: "Bonus", platformFee: "Platform fee",
  groupName: "Group", notes: "Notes",
};
const PCT = new Set(["revShare", "tax", "bonus", "platformFee"]);
export const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Val({ field, v }: { field: string; v: unknown }) {
  if (v == null || v === "") return <span className="text-muted-foreground">–</span>;
  if (field === "salesStatus" || field === "liveStatus") return <Chip kind={field === "salesStatus" ? "sales" : "live"} value={String(v)} />;
  if (PCT.has(field) && typeof v === "number") return <span className="num">{pctFmt(v)}</span>;
  if (field === "dateSigned" || field === "goLiveDate") return <span className="num whitespace-nowrap">{fmtDate(String(v))}</span>;
  return <span className={cn(field === "notes" && "line-clamp-3 [overflow-wrap:anywhere]")} title={String(v)}>{String(v)}</span>;
}

export function Stamp({ check }: { check: Check }) {
  return <>Last checked: {fmtWhen(check.checkedAt)} from {check.via === "SharePoint" ? "SharePoint" : "file"}</>;
}

export function WhatChanged({ check }: { check: Check }) {
  const r = check.result;
  const [other, setOther] = useState(false);
  const stats: [string, number][] = [["Rows read", r.sourceRows], ["Deals updated", r.updated], ["Field changes", r.changes.length], ["Added", r.added.length], ["Missing", r.gone.length]];
  return (
    <div className="grid gap-4 min-w-0" data-testid="panel-what-changed">
      <div className="text-xs text-muted-foreground" data-testid="text-last-checked">
        <span className="font-medium text-foreground"><Stamp check={check} /></span>
        <span> · {check.fileName}{check.fileModified ? `, saved ${fmtWhen(check.fileModified)}` : ""}</span>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {stats.map(([l, v]) => <div key={l} className="rounded-md bg-muted/50 px-2.5 py-1.5"><div className="text-[11px] text-muted-foreground">{l}</div><div className="num text-base font-bold" data-testid={`stat-${l.toLowerCase().replace(/\s/g, "-")}`}>{v}</div></div>)}
      </div>
      <section className="rounded-lg border min-w-0">
        <h3 className="border-b px-3 py-2 text-sm font-semibold">What changed</h3>
        {r.changes.length ? (
          <>
          <ul className="sm:hidden max-h-[45dvh] overflow-auto overscroll-contain divide-y text-sm" data-testid="list-changes">
            {r.changes.map((c, i) => (
              <li key={i} className="px-3 py-2" data-testid={`row-change-${i}`}>
                <div className="flex items-baseline justify-between gap-2"><span className="font-medium">{c.label}</span><span className="shrink-0 text-[11px] text-muted-foreground">{LABEL[c.field] || c.field}</span></div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs"><Val field={c.field} v={c.was} /><span className="text-muted-foreground">→</span><Val field={c.field} v={c.now} /></div>
              </li>
            ))}
          </ul>
          <div className="hidden sm:block max-h-[38dvh] overflow-auto overscroll-contain">
            <table className="w-full text-sm" data-testid="table-changes">
              <thead className="sticky top-0 bg-card text-[11px] uppercase tracking-wide text-muted-foreground shadow-[0_1px_0_hsl(var(--border))]"><tr><th className="px-3 py-1.5 text-left font-medium">Deal</th><th className="px-2 py-1.5 text-left font-medium">Field</th><th className="px-2 py-1.5 text-left font-medium">Was</th><th className="px-3 py-1.5 text-left font-medium">Now</th></tr></thead>
              <tbody>
                {r.changes.map((c, i) => (
                  <tr key={i} className="border-b last:border-0" data-testid={`row-change-${i}`}>
                    <td className="px-3 py-1.5 font-medium">{c.label}</td><td className="px-2 py-1.5 text-xs text-muted-foreground whitespace-nowrap">{LABEL[c.field] || c.field}</td>
                    <td className="px-2 py-1.5 text-xs"><Val field={c.field} v={c.was} /></td><td className="px-3 py-1.5 text-xs"><Val field={c.field} v={c.now} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : <p className="px-3 py-3 text-xs text-muted-foreground">No status, date or ETA changes compared with the published snapshot.</p>}
        {r.otherChanges.length > 0 && (
          <div className="border-t">
            <button className="flex w-full items-center gap-1 px-3 py-2 text-left text-xs font-medium" onClick={() => setOther(!other)} data-testid="button-other-changes">
              {other ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}Commercials, integration, group and notes ({r.otherChanges.length})
            </button>
            {other && (
              <div className="max-h-[30dvh] overflow-auto overscroll-contain">
                <table className="w-full text-sm"><tbody>
                  {r.otherChanges.map((c, i) => (
                    <tr key={i} className="border-t"><td className="px-3 py-1.5 font-medium align-top">{c.label}</td><td className="px-2 py-1.5 text-xs text-muted-foreground align-top whitespace-nowrap">{LABEL[c.field] || c.field}</td><td className="px-2 py-1.5 text-xs align-top max-w-[220px]"><Val field={c.field} v={c.was} /></td><td className="px-3 py-1.5 text-xs align-top max-w-[220px]"><Val field={c.field} v={c.now} /></td></tr>
                  ))}
                </tbody></table>
              </div>
            )}
          </div>
        )}
      </section>
      {(r.added.length > 0 || r.gone.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {r.added.length > 0 && <section className="rounded-lg border"><h3 className="border-b px-3 py-2 text-sm font-semibold">Added ({r.added.length})</h3><ul className="max-h-40 overflow-auto px-3 py-2 text-xs" data-testid="list-added">{r.added.map((a) => <li key={a} className="py-0.5">{a}</li>)}</ul></section>}
          {r.gone.length > 0 && <section className="rounded-lg border"><h3 className="border-b px-3 py-2 text-sm font-semibold">Missing from the sheet ({r.gone.length})</h3><p className="px-3 pt-2 text-[11px] text-muted-foreground">Kept on the site. Check whether these were removed on purpose.</p><ul className="max-h-40 overflow-auto px-3 py-2 text-xs" data-testid="list-missing">{r.gone.map((a) => <li key={a} className="py-0.5">{a}</li>)}</ul></section>}
        </div>
      )}
    </div>
  );
}

type Phase = { kind: "idle" } | { kind: "busy"; step: string } | { kind: "error"; message: string; notConfigured?: boolean };

export function SyncDialog({ open, onOpenChange, autoStart }: { open: boolean; onOpenChange: (o: boolean) => void; autoStart: number }) {
  const { published, check } = useDataset();
  const [cfg, setCfg] = useState<Config | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const fileRef = useRef<HTMLInputElement>(null);
  const configured = isConfigured(cfg);

  useEffect(() => { loadConfig().then((c) => { setCfg(c); prepareAuth(c); }); }, []);

  const fromSharePoint = async () => {
    if (!published || !cfg) return;
    if (!configured) { setPhase({ kind: "error", notConfigured: true, message: "Live SharePoint link not configured yet." }); return; }
    try {
      const f = await fetchFromSharePoint(cfg, (step) => setPhase({ kind: "busy", step }));
      setPhase({ kind: "busy", step: "Comparing with the published snapshot…" });
      await runSync(published, f.buf, { via: "SharePoint", fileName: f.name, fileModified: f.lastModified, fileUrl: f.webUrl });
      setPhase({ kind: "idle" });
    } catch (e: any) { setPhase({ kind: "error", message: e?.message || String(e) }); }
  };
  const fromFile = async (file: File | undefined) => {
    if (!file || !published) return;
    setPhase({ kind: "busy", step: `Reading ${file.name}…` });
    try {
      await runSync(published, await file.arrayBuffer(), { via: "file", fileName: file.name, fileModified: file.lastModified ? new Date(file.lastModified).toISOString() : null });
      setPhase({ kind: "idle" });
    } catch (e: any) { setPhase({ kind: "error", message: e?.message || String(e) }); }
    if (fileRef.current) fileRef.current.value = "";
  };

  // The header button opens the dialog and starts the SharePoint read straight away when it is configured.
  useEffect(() => {
    if (!open || !autoStart || !cfg || !published) return;
    if (configured) fromSharePoint();
    else setPhase({ kind: "error", notConfigured: true, message: "Live SharePoint link not configured yet." });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, cfg, published]);

  const busy = phase.kind === "busy";
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) { onOpenChange(o); if (!o) setPhase({ kind: "idle" }); } }}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-[760px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain p-4 sm:p-6" data-testid="dialog-sync">
        <DialogHeader>
          <DialogTitle>Check spreadsheet</DialogTitle>
          <DialogDescription>Reads Ahmed's Sales Pipeline Tracker AB.xlsx and applies it over the published snapshot{published ? ` of ${fmtWhen(published.generatedAt)}` : ""}. The result is kept in this browser only.</DialogDescription>
        </DialogHeader>

        {phase.kind === "error" && (
          <div className={cn("flex gap-2 rounded-md border px-3 py-2.5 text-sm", phase.notConfigured ? "bg-muted/50" : "border-[hsl(var(--chart-5)/0.4)] bg-[hsl(var(--chart-5)/0.08)]")} role="alert" data-testid="text-sync-message">
            <AlertTriangle className={cn("mt-0.5 h-4 w-4 shrink-0", phase.notConfigured ? "text-muted-foreground" : "text-[hsl(var(--chart-5))]")} />
            <div className="min-w-0 [overflow-wrap:anywhere]"><div className="font-medium">{phase.message}</div>{phase.notConfigured && <div className="text-xs text-muted-foreground">Load the spreadsheet from your computer instead. The README explains how to connect SharePoint.</div>}</div>
          </div>
        )}
        {busy && <div className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2.5 text-sm" role="status" data-testid="text-sync-progress"><Loader2 className="h-4 w-4 animate-spin" />{phase.step}</div>}

        <div className="flex flex-wrap items-center gap-2">
          <Button variant={configured ? "default" : "outline"} onClick={fromSharePoint} disabled={busy || !published || !cfg || !configured} data-testid="button-read-sharepoint" title={configured ? undefined : "Live SharePoint link not configured yet"}><CloudDownload className="mr-1.5 h-4 w-4" />Read from SharePoint</Button>
          <Button variant={configured ? "outline" : "default"} onClick={() => fileRef.current?.click()} disabled={busy || !published} data-testid="button-load-file"><FileUp className="mr-1.5 h-4 w-4" />Load the spreadsheet from your computer</Button>
          <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => fromFile(e.target.files?.[0])} data-testid="input-file" />
          {check && <Button variant="ghost" size="sm" className="sm:ml-auto" onClick={() => { clearCheck(); setPhase({ kind: "idle" }); }} disabled={busy} data-testid="button-reset"><RotateCcw className="mr-1.5 h-4 w-4" />Reset to published snapshot</Button>}
        </div>

        {check ? <WhatChanged check={check} /> : !busy && <p className="text-xs text-muted-foreground">Showing the published snapshot. Nothing has been checked in this browser yet.</p>}
      </DialogContent>
    </Dialog>
  );
}
