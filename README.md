# Rollout Tracker

A static, read-only view of Incentive Games' operator rollout: signed and live coverage against the 80% target in each planned market, the full sales pipeline (including rev share, tax, bonus and platform fee), a month-by-month history and data checks.

Live site: https://johnofgordon7.github.io/rollout-tracker/

Ahmed's **Sales Pipeline Tracker AB.xlsx** on SharePoint is the master. This site shows a published snapshot of it (`client/public/data.json`) and can re-check the live spreadsheet in your browser. Nothing is edited or saved on a server. There is no server.

## How the "Check spreadsheet" button works

1. You click **Check spreadsheet** in the header.
2. If SharePoint is configured (see below), a Microsoft sign-in popup opens. You sign in with your Incentive Games account and the site reads the workbook through Microsoft Graph, trying these in order:
   1. `shareUrl` from `config.json`, if set: `GET /shares/{u!base64url}/driveItem/content`
   2. The site and path: `GET /sites/{hostname}:/sites/{sitePath}` for the site id, then `GET /sites/{id}/drive/root:/{filePath}:/content` (the site's default Documents library)
   3. A search for the file name: `POST /search/query`, then `GET /me/drive/search(q='…')`
3. If SharePoint isn't configured yet, the dialog says **"Live SharePoint link not configured yet"**. You can still use **Load the spreadsheet from your computer** (always available) and pick the .xlsx from your synced OneDrive folder: `Incentive Games Operations - Documents\Sales\RM Sales\Sales Pipeline Tracker AB.xlsx`.
4. The workbook is parsed in the browser with SheetJS and run through `shared/sync.ts`. This is a line-by-line port of the monthly `sync.py`: the same column matching, status mapping, ETA parsing, live and signed rules, US-wide contracts from the "Old - USA" tab, and so on. The result is applied over the published snapshot.
5. Every page re-renders with the updated data. A **What changed** panel lists each field change (Deal / Field / Was / Now), added deals, and deals that are missing from the sheet. It also shows a "Last checked: … from SharePoint" (or "from file") stamp.
6. The result is kept in this browser's localStorage, so it survives a reload. **Reset to published snapshot** clears it. If a newer snapshot is published, the old check is cleared automatically.

If something goes wrong, the dialog says what happened in plain English. For example, "Sign in with your Incentive Games account" means Microsoft returned 401 or 403. "File not found at …" means 404. You also get a message if the browser blocks the popup.

## Connecting SharePoint (Azure app registration)

Ask an Entra ID (Azure AD) admin at Incentive Games to do this once:

1. Go to **Microsoft Entra admin center › App registrations › New registration**.
   - Name: `Rollout Tracker`
   - Supported account types: **Accounts in this organizational directory only (single tenant)**
   - Redirect URI: platform **Single-page application (SPA)**, URI `https://johnofgordon7.github.io/rollout-tracker/auth-redirect.html`
2. Under **Authentication**, add these SPA redirect URIs too: `https://johnofgordon7.github.io/rollout-tracker/` and, for local testing, `http://localhost:4173/rollout-tracker/auth-redirect.html`. Don't enable implicit grant; MSAL uses auth code + PKCE.
3. Under **API permissions › Add a permission › Microsoft Graph › Delegated**, add `Files.Read.All` and `Sites.Read.All` (`openid`, `profile` and `offline_access` are added automatically). Click **Grant admin consent for Incentive Games Ltd** so staff aren't asked to consent one by one.
4. From **Overview**, copy the **Application (client) ID** and the **Directory (tenant) ID**.
5. Put them in `client/public/config.json` and push to `main`:

```json
{
  "tenantId": "<Directory (tenant) ID>",
  "clientId": "<Application (client) ID>",
  "hostname": "incentivegames.sharepoint.com",
  "sitePath": "IncentiveGamesOperations",
  "filePath": "Sales/RM Sales/Sales Pipeline Tracker AB.xlsx",
  "shareUrl": ""
}
```

- `hostname` and `sitePath` come from the site URL. If the site opens at `https://incentivegames.sharepoint.com/sites/IncentiveGamesOperations`, the hostname is `incentivegames.sharepoint.com` and the sitePath is `IncentiveGamesOperations`. Check both against the real URL; `sitePath` is a guess based on the OneDrive folder name.
- `filePath` is the path inside the site's **Documents** library.
- `shareUrl` is optional. Paste a SharePoint "Copy link" URL for the file to skip the site lookup.
- The client ID and tenant ID aren't secrets. A SPA has no client secret, and only signed-in Incentive Games users who can already open the file can read it.

The sign-in popup returns to `auth-redirect.html`, a small page that only runs the MSAL redirect bridge (msal-browser v5 needs a dedicated redirect page).

## Publishing a new snapshot

The published data is `client/public/data.json`, exported from the Rollout Tracker database:

```bash
python3 script/export_snapshot.py /path/to/data.db   # writes client/public/data.json
git commit -am "Snapshot $(date +%F)" && git push    # the Pages workflow rebuilds the site
```

## Development

```bash
npm ci
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
npm run check      # type check
```

The `.github/workflows/pages.yml` workflow builds and deploys `dist/` to GitHub Pages on every push to `main`. In the repo settings, set **Pages › Source** to **GitHub Actions**. The site uses hash routing (`#/markets/Ontario`) and relative asset paths, so deep links work under `/rollout-tracker/`.

## Checking the sync port

`qa/validate/compare.sh <original rollout folder>` runs the original Python `sync.py` and the TypeScript port on the same database and on several edited copies of the sheet. It then compares the report, every deal field and the change log. The edited copies cover a status flip, new rows, a removed row, live dates, commercials, ETA text and US-wide contracts. The script needs python3 with openpyxl. `qa/shots.mjs` takes the Playwright screenshots and tests the file-picker sync.
