// Port of group() from cov/tracker/cco.py: operator name + market -> operator group used for market share.
const NA_US = ["New Jersey", "Pennsylvania", "Michigan", "West Virginia", "Connecticut", "Delaware", "Rhode Island", "Maine"];
const NA = [...NA_US, "Ontario", "Alberta"];
const G: Record<string, string> = {
  "bet365": "bet365", "bet99": "BET99", "betmgm": "BetMGM", "betway": "Super Group", "caesars": "Caesars", "wsop": "Caesars", "harrahs": "Caesars",
  "draft kings": "DraftKings", "golden nugget": "DraftKings", "jackpocket": "DraftKings", "entain": "Entain", "eurobet.it": "Entain",
  "ontario lottery group": "OLG", "aglc": "PlayAlberta (AGLC)", "penn interactive ventures": "Penn", "thescorebet": "Penn",
  "rush street": "Rush Street", "betfred": "Betfred", "rank group": "Rank", "leo vegas": "MGM / LeoVegas", "32red": "FDJ United / Kindred",
  "lindar media (mr q)": "Lindar Media", "skillonnet": "SkillOnNet", "hollywood bet": "Hollywoodbets", "supabets": "Supabets", "10bet": "10bet",
  "loto quebec": "Loto-Québec", "bclc": "BCLC", "alc": "Atlantic Lottery", "kaizen": "Kaizen", "hard rock": "Hard Rock", "fanatics": "Fanatics",
  "apollo": "Apollo / Casino Rewards", "superbet": "Superbet", "novibet": "Novibet", "opap": "Allwyn / OPAP", "betclic": "Banijay / Betclic",
  "solverde": "Solverde", "sportium": "CIRSA", "casino gran madrid": "Comar", "casino barcelona": "Casino Barcelona", "luckia egasa": "Luckia",
  "betty": "Betty Gaming", "parx": "Parx", "cordish": "Cordish", "comeon": "ComeOn Group", "betsson": "Betsson", "betsson group": "Betsson",
};

export function group(name: string, m: string): string {
  const n = name.trim().split("\u200b").join("").toLowerCase();
  let g: string | undefined = Object.prototype.hasOwnProperty.call(G, n) ? G[n] : undefined;
  if (n === "fan duel") g = NA.includes(m) ? "FanDuel (Flutter)" : "Flutter";
  if (["paddy power betfair", "skybet", "pokerstars", "sisal", "snai"].includes(n)) g = "Flutter";
  if (n === "gamesys") g = m === "United Kingdom" ? "Bally's Intralot" : "Bally's";
  if (["888", "william hill", "mr green group"].includes(n)) g = "Evoke";
  if (n === "kindred group") g = m === "Romania" ? "FDJ United" : "FDJ United / Kindred";
  if (n === "sportingbet") g = "Entain";
  if (["betflag", "goldbet", "lottomatica", "planetwin 365"].includes(n)) g = "Lottomatica";
  if (["netbet", "casino royale"].includes(n) && m === "Romania") g = "NetBet";
  if (m === "Spain" && n === "rank group") g = "Rank (or Betsson)";
  return g || name.trim();
}
