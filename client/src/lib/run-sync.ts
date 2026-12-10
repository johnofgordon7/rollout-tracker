import type { Snapshot } from "@shared/schema";
import { applyConfirmed } from "@/lib/confirmed";
import { saveCheck, type Check, type CheckVia } from "@/lib/store";

const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Parse the workbook, apply it over the published snapshot, and keep the result in this browser. */
export async function runSync(published: Snapshot, buf: ArrayBuffer, meta: { via: CheckVia; fileName: string; fileModified?: string | null; fileUrl?: string | null }): Promise<Check> {
  const [{ readWorkbook }, { readSheet, applySheet }] = await Promise.all([import("@shared/workbook"), import("@shared/sync")]);
  let wb;
  try { wb = readWorkbook(buf); } catch { throw new Error("That file couldn't be read as an Excel workbook. Choose the Sales Pipeline Tracker AB.xlsx file."); }
  const today = localToday();
  const sheet = readSheet(wb, today);
  if (!sheet.rows.size) throw new Error('No rows for the planned markets were found on the "Sales Pipeline" sheet.');
  const { data, ...result } = applySheet(published, sheet, { today });
  const conf: any[] = ((published as any).confirmed) || [];
  const fixed = applyConfirmed(data, conf);
  // a confirmed status is not a spreadsheet change: drop the flip-back the sheet would otherwise show
  const isConf = (label: string, field: string) => conf.some((c) => label.toLowerCase() === `${c.operator} · ${c.market}`.toLowerCase() && ["liveStatus", "goLiveDate", "salesStatus"].includes(field));
  result.changes = result.changes.filter((c: any) => !isConf(c.label, c.field));
  const check: Check = { v: 1, baseGeneratedAt: published.generatedAt, checkedAt: new Date().toISOString(), ...meta, result, data: fixed };
  saveCheck(check);
  return check;
}
