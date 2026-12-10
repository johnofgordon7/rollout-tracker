// Client-side Excel export with the same sheets and columns as the old /api/export.xlsx route.
import type { Data } from "@/lib/data";

export async function exportXlsx(data: Data) {
  const mod: any = await import("exceljs");
  const ExcelJS = mod.default || mod;
  const { deals, shares, markets, events } = data;
  const wb = new ExcelJS.Workbook();
  const add = (name: string, cols: [string, string, number][], rows: any[]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = cols.map(([header, key, width]) => ({ header, key, width }));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    rows.forEach((r) => ws.addRow(r));
    ws.autoFilter = { from: "A1", to: { row: 1, column: cols.length } };
  };
  const reg: Record<string, string> = Object.fromEntries(markets.map((m) => [m.name, m.region]));
  add("Pipeline", [["Region", "region", 14], ["Market", "market", 22], ["Operator", "operator", 26], ["Group", "groupName", 22], ["Sales status", "salesStatus", 15], ["Work order", "workOrder", 11], ["Date signed", "dateSigned", 12], ["Go-live ETA", "goLiveEta", 12], ["Go-live date", "goLiveDate", 12], ["Live status", "liveStatus", 14], ["Integration", "integration", 16], ["Rev share", "revShare", 10], ["Tax", "tax", 8], ["Bonus", "bonus", 8], ["Platform fee", "platformFee", 11], ["Owner", "owner", 10], ["Notes", "notes", 60], ["Source", "source", 18], ["Updated", "updatedAt", 20]],
    deals.map((d) => ({ ...d, region: reg[d.market] || "" })).sort((a, b) => (a.region + a.market + a.operator).localeCompare(b.region + b.market + b.operator)));
  add("Market shares", [["Market", "market", 22], ["Group", "groupName", 24], ["Brands", "brands", 36], ["Share mid %", "shareMid", 11], ["Share low %", "shareLow", 11], ["Share high %", "shareHigh", 11], ["In 80% set", "inSet", 10], ["Note", "note", 40]], shares);
  add("Markets", [["Market", "name", 24], ["Region", "region", 14], ["Focus", "focus", 8], ["Type", "type", 28], ["Confidence", "confidence", 14], ["Basis", "basis", 10], ["Target", "target", 8], ["Access", "access", 60]], markets);
  add("Change log", [["When", "at", 22], ["Deal", "label", 34], ["Field", "field", 14], ["From", "oldValue", 16], ["To", "newValue", 16]], events);
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `Rollout-Tracker-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
