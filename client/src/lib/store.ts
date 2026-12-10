// Published snapshot (data.json) plus an optional spreadsheet check kept in this browser's localStorage.
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { Snapshot } from "@shared/schema";
import type { SyncResult } from "@shared/sync";
import { loadConfirmed, applyConfirmed } from "@/lib/confirmed";

export type CheckVia = "SharePoint" | "file";
export type Check = {
  v: 1;
  baseGeneratedAt: string;  // which published snapshot the check was applied over
  checkedAt: string;        // ISO time of the check
  via: CheckVia;
  fileName: string;
  fileModified?: string | null;
  fileUrl?: string | null;
  result: Omit<SyncResult, "data">;
  data: Snapshot;
};

const KEY = "rollout-tracker:check:v1";
let current: Check | null = read();
const subs = new Set<() => void>();

function read(): Check | null {
  try { const s = localStorage.getItem(KEY); const c = s ? (JSON.parse(s) as Check) : null; return c && c.v === 1 && c.data?.deals ? c : null; } catch { return null; }
}
function emit() { subs.forEach((f) => f()); }
export function saveCheck(c: Check) {
  current = c;
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* storage full or blocked: keep it for this visit only */ }
  emit();
}
export function clearCheck() {
  current = null;
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  emit();
}
export function useCheck() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current, () => current);
}

export function usePublished() {
  return useQuery<Snapshot>({
    queryKey: ["published"],
    queryFn: async () => {
      const r = await fetch("./data.json", { cache: "no-cache" });
      if (!r.ok) throw new Error(`Could not load data.json (HTTP ${r.status})`);
      const snap: Snapshot = await r.json();
      const confirmed = await loadConfirmed();
      return { ...applyConfirmed(snap, confirmed), confirmed } as Snapshot;
    },
  });
}

/** The dataset every page renders: the local spreadsheet check if it was made over the current snapshot, else the snapshot. */
export function useDataset() {
  const pub = usePublished();
  const check = useCheck();
  const active = check && pub.data && check.baseGeneratedAt === pub.data.generatedAt ? check : null;
  return { published: pub.data, check: active, staleCheck: !!(check && pub.data && !active), data: active?.data ?? pub.data, isLoading: pub.isLoading, error: pub.error as Error | null };
}
