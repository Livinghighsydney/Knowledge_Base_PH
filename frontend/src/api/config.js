// API base URL.
// - Local dev: leave VITE_API_BASE unset → requests hit "/api/v1" and the Vite
//   dev server proxies them to the backend (see vite.config.js).
// - Production (Vercel): set VITE_API_BASE to the backend origin, e.g.
//   https://livinghigh-api.up.railway.app
const origin = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");
export const API_BASE = `${origin}/api/v1`;
