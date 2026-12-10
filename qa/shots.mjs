// QA: screenshots + file-picker sync test against the static build served under /rollout-tracker/.
// Usage: node qa/shots.mjs http://localhost:4173/rollout-tracker/ /tmp/val/variants/flip.xlsx
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE = process.argv[2] || "http://localhost:4173/rollout-tracker/";
const FLIP = process.argv[3];
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname));
const problems = [];
const log = (...a) => console.log(...a);
const VIEWS = [["desktop", { viewport: { width: 1440, height: 900 } }], ["phone", { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];

const browser = await chromium.launch();
function watch(page, tag) {
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`[${tag}] console.${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`[${tag}] pageerror: ${e.message}`));
  page.on("requestfailed", (r) => { if (!/fontshare/.test(r.url())) problems.push(`[${tag}] requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`[${tag}] HTTP ${r.status()}: ${r.url()}`); });
}
const settle = async (page) => { await page.waitForLoadState("networkidle"); await page.waitForTimeout(400); };

for (const [name, opts] of VIEWS) {
  const ctx = await browser.newContext({ ...opts, acceptDownloads: true });
  const page = await ctx.newPage(); watch(page, name);
  for (const [slug, hash] of [["overview", "#/"], ["markets", "#/markets/Ontario"], ["pipeline", "#/pipeline"]]) {
    await page.goto(BASE + hash); await settle(page);
    await page.screenshot({ path: `${OUT}/${slug}-${name}.png`, fullPage: true });
    // horizontal overflow check
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) problems.push(`[${name}] ${slug}: page scrolls sideways by ${over}px`);
    log(`shot ${slug}-${name}.png`);
  }
  if (FLIP) {
    await page.goto(BASE + "#/pipeline"); await settle(page);
    await page.getByTestId("button-check-spreadsheet").click();
    await page.getByTestId("text-sync-message").waitFor();
    const msg = await page.getByTestId("text-sync-message").innerText();
    if (!/Live SharePoint link not configured yet/.test(msg)) problems.push(`[${name}] not-configured message missing: ${msg}`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/sync-not-configured-${name}.png` });
    await page.getByTestId("input-file").setInputFiles(FLIP);
    await page.getByTestId("panel-what-changed").waitFor();
    await page.waitForTimeout(500);
    const rows = await page.locator("[data-testid^=row-change-]:visible, [data-testid^=trow-change-]:visible").allInnerTexts();
    log(`[${name}] What changed rows:`, rows.map((r) => r.replace(/\s+/g, " ")));
    if (!rows.some((r) => /888 · Alberta/.test(r) && /Sales status/.test(r) && /Signed/.test(r))) problems.push(`[${name}] flip not shown in What changed`);
    const stamp = await page.getByTestId("text-last-checked").innerText();
    if (!/Last checked: .* from file/.test(stamp)) problems.push(`[${name}] stamp wrong: ${stamp}`);
    await page.screenshot({ path: `${OUT}/sync-what-changed-${name}.png` });
    await page.keyboard.press("Escape");
    // survives a reload
    await page.reload(); await settle(page);
    if (!(await page.getByTestId("banner-check").isVisible())) problems.push(`[${name}] banner missing after reload`);
    await page.getByTestId("input-search").fill("888");
    const row = await page.locator("tr", { hasText: "Alberta" }).filter({ hasText: "888" }).first().innerText();
    if (!/Signed/.test(row)) problems.push(`[${name}] pipeline row not updated after reload: ${row}`);
    await page.screenshot({ path: `${OUT}/pipeline-after-sync-${name}.png`, fullPage: true });
    // reset
    await page.getByTestId("button-reset-banner").click();
    if (await page.getByTestId("banner-check").count()) problems.push(`[${name}] reset did not clear the banner`);
    const after = await page.locator("tr", { hasText: "Alberta" }).filter({ hasText: "888" }).first().innerText();
    if (/\bSigned\b/.test(after)) problems.push(`[${name}] reset did not restore snapshot: ${after}`);
    log(`[${name}] sync test done; reset ok`);
  }
  if (name === "desktop") {
    // deep link, export, read-only details
    await page.goto(BASE + "#/markets/Alberta"); await settle(page);
    const t = await page.getByTestId("text-market-name").innerText(); if (t !== "Alberta") problems.push(`deep link shows ${t}`);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("button-export").click()]);
    const f = `/tmp/${dl.suggestedFilename()}`; await dl.saveAs(f); log("export:", dl.suggestedFilename(), fs.statSync(f).size, "bytes");
    await page.goto(BASE + "#/pipeline"); await settle(page);
    await page.locator("[data-testid^=row-pipeline-]").first().click();
    await page.getByTestId("sheet-deal").waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/deal-details-desktop.png` });
    await page.keyboard.press("Escape");
    // with a client id configured, the SharePoint button should open the Microsoft sign-in popup with our redirect page
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p2 = await ctx2.newPage(); watch(p2, "msal");
    await p2.route("**/config.json", (r) => r.fulfill({ json: { tenantId: "00000000-0000-0000-0000-000000000000", clientId: "11111111-1111-1111-1111-111111111111", hostname: "incentivegames.sharepoint.com", sitePath: "IncentiveGamesOperations", filePath: "Sales/RM Sales/Sales Pipeline Tracker AB.xlsx", shareUrl: "" } }));
    await p2.route("https://login.microsoftonline.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>stub</title>stub" }));
    await p2.goto(BASE + "#/"); await settle(p2);
    const [pop] = await Promise.all([p2.waitForEvent("popup", { timeout: 15000 }), p2.getByTestId("button-check-spreadsheet").click()]);
    await pop.waitForURL(/login\.microsoftonline\.com/, { timeout: 15000 }).catch(() => {});
    const u = new URL(pop.url());
    log("sign-in popup:", u.origin + u.pathname, "redirect_uri=", u.searchParams.get("redirect_uri"), "scope=", u.searchParams.get("scope"));
    if (!/login\.microsoftonline\.com/.test(u.host)) problems.push(`popup went to ${pop.url()}`);
    await pop.close();
    await p2.getByTestId("text-sync-message").waitFor({ timeout: 30000 }).catch(() => {});
    log("after closing popup:", (await p2.getByTestId("text-sync-message").innerText().catch(() => "(no message)")).replace(/\s+/g, " "));
    // remove expected noise from the stubbed sign-in
    for (let i = problems.length - 1; i >= 0; i--) if (problems[i].startsWith("[msal]") && /login\.microsoftonline|BrowserAuthError|user_cancelled|popup/i.test(problems[i])) problems.splice(i, 1);
    await ctx2.close();
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/qa-log.txt`, problems.length ? problems.join("\n") + "\n" : "No console errors, failed requests or layout overflow found.\n");
log(problems.length ? `PROBLEMS:\n${problems.join("\n")}` : "QA clean");
