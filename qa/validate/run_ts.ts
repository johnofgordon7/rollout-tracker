// Run the TypeScript sync port: tsx qa/validate/run_ts.ts <snapshot.json> <xlsx> <today YYYY-MM-DD> <out.json>
import fs from "node:fs";
import { readWorkbook } from "../../shared/workbook";
import { readSheet, applySheet } from "../../shared/sync";

const [snapPath, xlsxPath, today, outPath] = process.argv.slice(2);
const snap = JSON.parse(fs.readFileSync(snapPath, "utf8"));
const sheet = readSheet(readWorkbook(fs.readFileSync(xlsxPath)), today);
const r = applySheet(snap, sheet, { today });
const fmt = (v: any) => (v === null || v === undefined || v === "" ? "–" : String(v));
const d = new Date(today + "T00:00:00Z");
const title = `${String(d.getUTCDate()).padStart(2, "0")} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const rep = [`# Rollout Tracker sync, ${title}`, "", `- Source rows in planned markets: ${r.sourceRows}`,
  `- Deals updated: ${r.updated}; tracked field changes: ${r.changes.length}`, `- New deals added: ${r.added.length}`,
  `- In the app but no longer in the sheet (kept, please check): ${r.gone.length}`, ""];
if (r.changes.length) { rep.push("## Changes", "", "| Deal | Field | Was | Now |", "|---|---|---|---|"); for (const c of r.changes) rep.push(`| ${c.label} | ${c.field} | ${fmt(c.was)} | ${fmt(c.now)} |`); }
if (r.added.length) rep.push("", "## Added", "", ...r.added.map((a) => `- ${a}`));
if (r.gone.length) rep.push("", "## Missing from the sheet", "", ...r.gone.map((g) => `- ${g}`));
const strip = ({ updatedAt, ...x }: any) => x;
fs.writeFileSync(outPath, JSON.stringify({
  report: rep.join("\n") + "\n",
  deals: r.data.deals.map(strip).sort((a: any, b: any) => a.id - b.id),
  events: [...r.data.events].reverse().map(({ id, at, ...e }: any) => e),
}, null, 1));
console.log(rep.slice(0, 6).join("\n"));
