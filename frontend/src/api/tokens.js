// Token persistence for the session (access + refresh in localStorage).
const ACCESS = "lh_access";
const REFRESH = "lh_refresh";

// Subscribers notified whenever the stored tokens change (refresh, login,
// logout). Long-lived consumers like the audit WebSocket use this to pick up a
// freshly-rotated access token without polling.
const listeners = new Set();

export const onTokensChanged = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

const emit = () => {
  for (const cb of listeners) {
    try {
      cb(getAccess());
    } catch {
      /* a bad listener must not break token persistence */
    }
  }
};

export const getAccess = () => localStorage.getItem(ACCESS);
export const getRefresh = () => localStorage.getItem(REFRESH);

export function setTokens(access, refresh) {
  if (access) localStorage.setItem(ACCESS, access);
  if (refresh) localStorage.setItem(REFRESH, refresh);
  emit();
}

export function clearTokens() {
  localStorage.removeItem(ACCESS);
  localStorage.removeItem(REFRESH);
  emit();
}
