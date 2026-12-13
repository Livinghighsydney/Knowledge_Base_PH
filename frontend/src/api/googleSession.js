// Google access token for the current app session.
// Persists across modal open/close + navigation, cleared on logout or expiry.
const KEY = "lh_google_token";

export const getGoogleToken = () => sessionStorage.getItem(KEY);
export const setGoogleToken = (t) =>
  t ? sessionStorage.setItem(KEY, t) : sessionStorage.removeItem(KEY);
export const clearGoogleToken = () => sessionStorage.removeItem(KEY);
