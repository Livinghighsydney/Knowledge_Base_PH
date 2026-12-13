// Per-card accent colours for the knowledge base grid, as "R G B" triples so
// CSS can use them with any alpha: rgb(var(--accent) / 0.12).
// Known modules/departments get a fixed colour; anything else (new modules,
// custom departments) gets a stable colour picked from its key.

const PALETTE = {
  blue: "37 89 217",
  indigo: "79 70 229",
  violet: "124 58 237",
  rose: "225 29 72",
  amber: "217 119 6",
  orange: "234 88 12",
  emerald: "5 150 105",
  teal: "13 148 136",
  sky: "2 132 199",
  slate: "100 116 139",
};

const FIXED = {
  // modules
  properties: "blue",
  departments: "indigo",
  archive: "slate",
  company: "sky",
  employees: "emerald",
  policies: "violet",
  // departments
  helpdesk: "teal",
  marketing: "rose",
  accounting: "amber",
  directors: "indigo",
  leasing: "emerald",
  cleaning: "sky",
  maintenance: "orange",
  leadership: "violet",
  onshore: "teal",
  offshore: "blue",
};

const ROTATION = ["blue", "teal", "violet", "amber", "rose", "emerald", "indigo", "sky", "orange"];

export function accentFor(key) {
  const k = String(key || "").toLowerCase();
  if (FIXED[k]) return PALETTE[FIXED[k]];
  let h = 0;
  for (let i = 0; i < k.length; i += 1) h = (h * 31 + k.charCodeAt(i)) >>> 0;
  return PALETTE[ROTATION[h % ROTATION.length]];
}
