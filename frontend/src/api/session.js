// Single source of truth for refreshing the access token.
//
// The backend rotates refresh tokens and flags re-use: if two refreshes fire
// with the same refresh token, the second is treated as a stolen-token replay
// and ALL sessions are revoked. So every refresh — from the axios interceptor
// or the audit WebSocket — must funnel through this one coalesced call.
import axios from "axios";

import { API_BASE } from "./config";
import { getRefresh, setTokens } from "./tokens";

let inflight = null;

/**
 * Rotate the token pair. Concurrent callers share one in-flight request.
 * Resolves with the new access token; rejects if there's no refresh token or
 * the refresh fails. `setTokens` notifies token-change subscribers on success.
 */
export function refreshTokens() {
  if (inflight) return inflight;
  const refresh = getRefresh();
  if (!refresh) return Promise.reject(new Error("no refresh token"));

  inflight = axios
    .post(`${API_BASE}/auth/refresh`, { refresh_token: refresh })
    .then(({ data }) => {
      setTokens(data.access_token, data.refresh_token);
      return data.access_token;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
