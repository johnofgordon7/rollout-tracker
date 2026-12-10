// Plain data types for the static, read-only Rollout Tracker. The spreadsheet is the master.
export const SALES_STATUSES = ["Not started", "Not approached", "In discussion", "Contract sent", "Signed", "Lost", "Not pursuing"] as const;
export const LIVE_STATUSES = ["Not live", "Integrating", "In certification", "Live", "Paused", "Removed"] as const;

export type Deal = {
  id: number;
  operator: string;
  groupName: string;
  market: string;
  salesStatus: string;
  workOrder: string;
  dateSigned: string | null;
  goLiveEta: string | null;
  goLiveDate: string | null;
  liveStatus: string;
  integration: string;
  revShare: number | null;
  tax: number | null;
  bonus: number | null;
  platformFee: number | null;
  owner: string;
  notes: string;
  source: string;
  updatedAt: string | null;
};
export type Share = { id: number; market: string; groupName: string; brands: string; shareMid: number | null; shareLow: number | null; shareHigh: number | null; inSet: boolean; note: string };
export type Market = { name: string; region: string; focus: boolean; type: string; confidence: string; access: string; basis: string; restricted: boolean; paused: boolean; target: number };
export type Event = { id: number; dealId: number; label: string; field: string; oldValue: string | null; newValue: string | null; at: string };
export type Snapshot = { generatedAt: string; source: string; deals: Deal[]; shares: Share[]; markets: Market[]; events: Event[] };
