// Region settings: the ONLY place region-specific values live in the frontend.
// AU and PH share the same code; only these values (and their env vars) differ.
//
//   AU: timezone Australia/Sydney, locale en-AU, area label "Suburb"
//   PH: timezone Asia/Manila,      locale en-PH, area label "Area"

const env = import.meta.env;

export const TIMEZONE = env.VITE_APP_TIMEZONE || "Asia/Manila";
export const LOCALE = env.VITE_APP_LOCALE || "en-PH";

// Short name of the time zone for analytics labels, e.g. "Manila time".
export const TIMEZONE_LABEL = env.VITE_APP_TIMEZONE_LABEL || "Manila time";

// What a property's locality is called in the UI. The DB field is always `suburb`.
export const AREA_LABEL = "Area";
export const AREA_LABEL_LOWER = "area";

// Email domain for placeholders and demo data.
export const EMAIL_DOMAIN = "livinghigh.com.ph";

// Brand copy on the login panel.
export const REGION_NAME = "the Philippines"; // "…the team behind co-living in the Philippines."
export const REGION_STAT = "Philippines";    // stat tile above the "Co-living" label

// Region badge shown next to the page titles ("which country's KB am I in?").
// The flag is an inline SVG (Windows browsers don't render flag emoji).
export const REGION_BADGE = "Philippines";
export const REGION_FLAG_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 6 3">' +
  '<rect width="6" height="1.5" fill="#0038A8"/>' +
  '<rect y="1.5" width="6" height="1.5" fill="#CE1126"/>' +
  '<path d="M0 0L2.6 1.5L0 3Z" fill="#fff"/>' +
  '<circle cx="0.87" cy="1.5" r="0.3" fill="#FCD116"/>' +
  '<g fill="#FCD116"><circle cx="0.24" cy="0.36" r="0.09"/><circle cx="0.24" cy="2.64" r="0.09"/><circle cx="2.2" cy="1.5" r="0.09"/></g>' +
  "</svg>";

// Greeting on the login brand panel ("Mabuhay" = welcome, in Filipino).
export const REGION_GREETING = "Mabuhay";

// Region colours (the Philippine flag): royal blue, red, sun gold.
// Exposed as CSS variables --region-blue / --region-red / --region-gold by
// applyRegionTheme(), called once at startup in main.jsx.
export const REGION_THEME = {
  blue: "#0038A8",
  red: "#CE1126",
  gold: "#FCD116",
};

export function applyRegionTheme() {
  const root = document.documentElement.style;
  root.setProperty("--region-blue", REGION_THEME.blue);
  root.setProperty("--region-red", REGION_THEME.red);
  root.setProperty("--region-gold", REGION_THEME.gold);
}
