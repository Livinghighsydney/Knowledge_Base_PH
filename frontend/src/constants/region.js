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
