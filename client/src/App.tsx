import { useEffect, useState } from "react";
import { Switch, Route, Router, Link, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import NotFound from "@/pages/not-found";
import Overview from "@/pages/overview";
import Markets from "@/pages/markets";
import Pipeline from "@/pages/pipeline";
import Monthly from "@/pages/monthly";
import Checks from "@/pages/checks";
import { Download, Moon, Sun, FileSpreadsheet, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { SyncDialog, Stamp, fmtWhen } from "@/components/sync-dialog";
import { useDataset, clearCheck } from "@/lib/store";
import { exportXlsx } from "@/lib/export";
import { useToast } from "@/hooks/use-toast";

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: Infinity, retry: 1 } } });

const TABS = [["/", "Overview"], ["/markets", "Markets"], ["/monthly", "Month by month"], ["/pipeline", "Pipeline"], ["/checks", "Checks"]] as const;

function Shell() {
  const [loc] = useLocation();
  const [dark, setDark] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  const active = (p: string) => (p === "/" ? loc === "/" : loc.startsWith(p));
  const { data, check, staleCheck, published, error } = useDataset();
  const { toast } = useToast();
  const [syncOpen, setSyncOpen] = useState(false);
  const [autoStart, setAutoStart] = useState(0);
  const [exporting, setExporting] = useState(false);
  useEffect(() => { if (staleCheck) { clearCheck(); toast({ title: "A newer snapshot was published", description: "Your earlier spreadsheet check was cleared. Check again to compare." }); } }, [staleCheck]);
  const doExport = async () => {
    if (!data) return;
    setExporting(true);
    try { await exportXlsx(data); } catch (e: any) { toast({ title: "Could not export", description: e?.message, variant: "destructive" }); }
    setExporting(false);
  };
  const startCheck = () => { setSyncOpen(true); setAutoStart((n) => n + 1); };
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-1 px-4 sm:px-6 py-2 md:py-0 md:h-14">
          <div className="flex items-center gap-2 shrink-0">
            <svg viewBox="0 0 24 24" className="h-6 w-6" aria-label="Rollout Tracker"><rect x="2" y="2" width="20" height="20" rx="5" fill="hsl(var(--foreground))" /><path d="M6 16h3.5V12H6zm4.25 0h3.5V9h-3.5zm4.25 0H18V6.5h-3.5z" fill="hsl(var(--background))" /><path d="M5 7.5h14" stroke="hsl(var(--chart-3))" strokeWidth="1.4" strokeDasharray="2 1.5" /></svg>
            <div className="leading-tight"><div className="text-sm font-bold">Rollout Tracker</div><div className="text-[11px] text-muted-foreground hidden sm:block">Signed and live vs 80% per market</div></div>
          </div>
          <nav className="order-last md:order-none -mx-1 flex w-full md:w-auto min-w-0 md:flex-1 gap-1 overflow-x-auto" aria-label="Sections">
            {TABS.map(([p, l]) => <Link key={p} href={p} className={cn("whitespace-nowrap rounded-md px-3 py-1.5 text-sm", active(p) ? "bg-accent font-medium" : "text-muted-foreground hover:text-foreground")} data-testid={`tab-${l}`}>{l}</Link>)}
          </nav>
          <div className="ml-auto md:ml-0 flex shrink-0 items-center gap-1">
            <Button size="sm" onClick={startCheck} disabled={!published} data-testid="button-check-spreadsheet"><FileSpreadsheet className="mr-1.5 h-4 w-4" />Check spreadsheet</Button>
            <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={doExport} disabled={!data || exporting} data-testid="button-export"><Download className="mr-1.5 h-4 w-4" />Export Excel</Button>
            <Button variant="ghost" size="icon" className="sm:hidden" onClick={doExport} disabled={!data || exporting} aria-label="Export Excel"><Download className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" onClick={() => setDark(!dark)} aria-label="Toggle dark mode" data-testid="button-theme">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button>
          </div>
        </div>
      </header>
      {check && (
        <div className="border-b bg-[hsl(var(--chart-1)/0.12)]" data-testid="banner-check">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-3 gap-y-1 px-4 sm:px-6 py-2 text-xs">
            <span className="font-medium"><Stamp check={check} /></span>
            <span className="text-muted-foreground">{check.result.changes.length} field changes · {check.result.added.length} added · {check.result.gone.length} missing from the sheet</span>
            <span className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSyncOpen(true)} data-testid="button-what-changed">What changed</Button>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={clearCheck} data-testid="button-reset-banner"><RotateCcw className="mr-1 h-3.5 w-3.5" />Reset to published snapshot</Button>
            </span>
          </div>
        </div>
      )}
      <SyncDialog open={syncOpen} onOpenChange={setSyncOpen} autoStart={autoStart} />
      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 py-5">
        {error && <div className="mb-4 rounded-md border px-3 py-2 text-sm" role="alert">Could not load the published data. {error.message}</div>}
        <Switch>
          <Route path="/" component={Overview} />
          <Route path="/markets" component={Markets} />
          <Route path="/markets/:name" component={Markets} />
          <Route path="/monthly" component={Monthly} />
          <Route path="/pipeline" component={Pipeline} />
          <Route path="/checks" component={Checks} />
          <Route component={NotFound} />
        </Switch>
      </main>
      <footer className="mx-auto max-w-[1440px] px-4 sm:px-6 pb-6 text-[11px] text-muted-foreground" data-testid="text-footer">
        {published ? <>Published snapshot: {fmtWhen(published.generatedAt)}. Read-only; Ahmed's Sales Pipeline Tracker is the master.</> : "Loading…"}
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router hook={useHashLocation}><Shell /></Router>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
