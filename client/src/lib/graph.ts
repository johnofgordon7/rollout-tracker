// Reads the Sales Pipeline Tracker from SharePoint through Microsoft Graph, signed in with MSAL (popup, delegated).
import type { PublicClientApplication, AuthenticationResult } from "@azure/msal-browser";

export type Config = {
  tenantId: string;
  clientId: string;
  hostname: string;          // e.g. incentivegames.sharepoint.com
  sitePath: string;          // e.g. IncentiveGamesOperations (the part after /sites/)
  filePath: string;          // path inside the site's default Documents library
  shareUrl: string;          // optional: a SharePoint "Copy link" URL to the file
  redirectPath?: string;     // sign-in redirect page, relative to the site root
};
export const DEFAULT_CONFIG: Config = { tenantId: "", clientId: "", hostname: "", sitePath: "", filePath: "Sales/RM Sales/Sales Pipeline Tracker AB.xlsx", shareUrl: "", redirectPath: "auth-redirect.html" };
const SCOPES = ["Files.Read.All", "Sites.Read.All"];
const G = "https://graph.microsoft.com/v1.0";

export async function loadConfig(): Promise<Config> {
  try {
    const r = await fetch("./config.json", { cache: "no-cache" });
    if (!r.ok) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...(await r.json()) };
  } catch { return DEFAULT_CONFIG; }
}
export const isConfigured = (c: Config | null | undefined) => !!c?.clientId?.trim();

export class SyncError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

let pcaP: Promise<PublicClientApplication> | null = null;
let pcaKey = "";
function client(cfg: Config): Promise<PublicClientApplication> {
  const k = `${cfg.tenantId}|${cfg.clientId}`;
  if (pcaP && pcaKey === k) return pcaP;
  pcaKey = k;
  pcaP = (async () => {
    const { PublicClientApplication } = await import("@azure/msal-browser");
    const siteRoot = window.location.origin + window.location.pathname.replace(/[^/]*$/, "");
    const app = new PublicClientApplication({
      auth: {
        clientId: cfg.clientId.trim(),
        authority: `https://login.microsoftonline.com/${cfg.tenantId.trim() || "organizations"}`,
        redirectUri: new URL(cfg.redirectPath || "auth-redirect.html", siteRoot).href,
      },
      cache: { cacheLocation: "sessionStorage" },
    });
    await app.initialize();
    return app;
  })();
  pcaP.catch(() => { pcaP = null; });
  return pcaP;
}

/** Load MSAL ahead of the click so the sign-in popup opens inside the user's click. */
export const prepareAuth = (cfg: Config) => (isConfigured(cfg) ? client(cfg).catch(() => null) : Promise.resolve(null));

async function token(cfg: Config): Promise<string> {
  const app = await client(cfg);
  const account = app.getActiveAccount() || app.getAllAccounts()[0];
  let res: AuthenticationResult | null = null;
  if (account) {
    try { res = await app.acquireTokenSilent({ scopes: SCOPES, account }); } catch { res = null; }
  }
  if (!res) {
    try { res = await app.acquireTokenPopup({ scopes: SCOPES, prompt: account ? undefined : "select_account" }); }
    catch (e: any) {
      const code = String(e?.errorCode || e?.message || "");
      if (/popup_window_error|empty_window_error|popup.*block/i.test(code)) throw new SyncError("Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.");
      if (/user_cancelled|user_canceled|cancel|timed_out|window_closed/i.test(code)) throw new SyncError("The sign-in window was closed before sign-in finished. Sign in with your Incentive Games account to read the live spreadsheet.");
      if (/AADSTS50020|AADSTS90072|AADSTS50034/.test(code)) throw new SyncError("That account isn't in the Incentive Games directory. Sign in with your Incentive Games account.", 401);
      if (/AADSTS65001|consent/i.test(code)) throw new SyncError("The app needs permission to read files. Ask an Incentive Games admin to grant consent to the Rollout Tracker app, then try again.", 403);
      if (/AADSTS50011|redirect/i.test(code)) throw new SyncError("The sign-in redirect address isn't registered for this app. Add it to the Azure app registration (see README).");
      throw new SyncError(`Sign-in failed: ${e?.errorMessage || e?.message || code}`);
    }
  }
  app.setActiveAccount(res.account);
  return res.accessToken;
}

async function gfetch(url: string, tok: string, init?: RequestInit) {
  let r: Response;
  try { r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${tok}`, ...(init?.headers || {}) } }); }
  catch { throw new SyncError("Couldn't reach Microsoft Graph. Check your connection and try again."); }
  if (!r.ok) {
    let msg = ""; try { msg = (await r.json())?.error?.message || ""; } catch { /* not json */ }
    throw new SyncError(msg || `HTTP ${r.status}`, r.status);
  }
  return r;
}

type Item = { name: string; webUrl?: string; lastModifiedDateTime?: string; "@microsoft.graph.downloadUrl"?: string };
/** Metadata first (name, modified date, download URL), then /content; fall back to the pre-signed download URL. */
async function download(metaUrl: string, contentUrl: string, tok: string) {
  const meta: Item = await (await gfetch(metaUrl, tok)).json();
  let buf: ArrayBuffer;
  try { buf = await (await gfetch(contentUrl, tok)).arrayBuffer(); }
  catch (e) {
    const dl = meta["@microsoft.graph.downloadUrl"];
    if (!dl || (e instanceof SyncError && e.status && e.status < 500)) throw e; // only retry network/CORS or server errors
    const r = await fetch(dl); if (!r.ok) throw new SyncError(`HTTP ${r.status}`, r.status);
    buf = await r.arrayBuffer();
  }
  return { buf, name: meta.name, webUrl: meta.webUrl || null, lastModified: meta.lastModifiedDateTime || null };
}

const enc = (p: string) => p.split("/").filter(Boolean).map(encodeURIComponent).join("/");
export function shareId(url: string) {
  const b64 = btoa(unescape(encodeURIComponent(url.trim())));
  return "u!" + b64.replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");
}

export type Fetched = { buf: ArrayBuffer; name: string; webUrl: string | null; lastModified: string | null; how: string };

export async function fetchFromSharePoint(cfg: Config, step: (s: string) => void): Promise<Fetched> {
  if (!isConfigured(cfg)) throw new SyncError("Live SharePoint link not configured yet.");
  step("Signing in with Microsoft…");
  const tok = await token(cfg);
  const fileName = cfg.filePath.split("/").pop() || "Sales Pipeline Tracker AB.xlsx";
  const where = `${cfg.hostname || "SharePoint"}${cfg.sitePath ? `/sites/${cfg.sitePath}` : ""} › Documents › ${cfg.filePath}`;
  const errs: SyncError[] = [];

  // a. share link
  if (cfg.shareUrl.trim()) {
    step("Opening the share link…");
    const base = `${G}/shares/${shareId(cfg.shareUrl)}/driveItem`;
    try { return { ...(await download(base, `${base}/content`, tok)), how: "share link" }; } catch (e) { errs.push(e as SyncError); }
  }
  // b. site + path in the default Documents library
  if (cfg.hostname.trim() && cfg.sitePath.trim()) {
    step("Finding the SharePoint site…");
    try {
      const site = await (await gfetch(`${G}/sites/${cfg.hostname.trim()}:/sites/${enc(cfg.sitePath)}?$select=id`, tok)).json();
      step("Reading the spreadsheet…");
      const p = enc(cfg.filePath);
      return { ...(await download(`${G}/sites/${site.id}/drive/root:/${p}`, `${G}/sites/${site.id}/drive/root:/${p}:/content`, tok)), how: "site path" };
    } catch (e) { errs.push(e as SyncError); }
  }
  // c. search by file name
  step(`Searching for “${fileName}”…`);
  try {
    let hit: { driveId: string; id: string } | null = null;
    try {
      const body = { requests: [{ entityTypes: ["driveItem"], query: { queryString: `filename:"${fileName}"` }, from: 0, size: 25 }] };
      const j = await (await gfetch(`${G}/search/query`, tok, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      const hits: any[] = (j?.value?.[0]?.hitsContainers || []).flatMap((c: any) => c.hits || []).map((h: any) => h.resource).filter((r: any) => r?.name?.toLowerCase() === fileName.toLowerCase());
      const best = hits.find((r) => /RM(%20| )Sales/i.test(r.webUrl || "")) || hits[0];
      if (best?.parentReference?.driveId) hit = { driveId: best.parentReference.driveId, id: best.id };
    } catch (e) { errs.push(e as SyncError); }
    if (!hit) {
      const j = await (await gfetch(`${G}/me/drive/search(q='${encodeURIComponent(fileName.replace(/'/g, "''"))}')`, tok)).json();
      const best = (j?.value || []).find((r: any) => r?.name?.toLowerCase() === fileName.toLowerCase());
      if (best) hit = { driveId: best.parentReference?.driveId, id: best.id };
    }
    if (hit) {
      step("Reading the spreadsheet…");
      const base = `${G}/drives/${hit.driveId}/items/${hit.id}`;
      return { ...(await download(base, `${base}/content`, tok)), how: "search" };
    }
    errs.push(new SyncError("not found", 404));
  } catch (e) { errs.push(e as SyncError); }

  if (errs.some((e) => e.status === 401 || e.status === 403)) throw new SyncError(`Sign in with your Incentive Games account. Microsoft refused access to the spreadsheet (HTTP ${errs.find((e) => e.status === 401 || e.status === 403)!.status}). If you are signed in, ask for access to ${where}.`, 403);
  if (errs.some((e) => e.status === 404) || !errs.length) throw new SyncError(`File not found at ${where}. Check the path in config.json, or load the file from your computer.`, 404);
  throw new SyncError(`Couldn't read the spreadsheet from SharePoint: ${errs[errs.length - 1].message}`);
}
