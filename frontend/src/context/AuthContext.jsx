import { createContext, useContext, useEffect, useState } from "react";

import * as authApi from "../api/auth";
import { clearGoogleToken } from "../api/googleSession";
import { clearTokens, getAccess, setTokens } from "../api/tokens";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    (async () => {
      if (!getAccess()) return setBooting(false);
      try {
        setUser(await authApi.fetchMe());
      } catch {
        clearTokens();
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  async function signIn(email, password) {
    const tokens = await authApi.login(email, password);
    setTokens(tokens.access_token, tokens.refresh_token);
    const me = await authApi.fetchMe();
    setUser(me);
    return me;
  }

  async function acceptInvite(token, firstName, lastName, password) {
    const tokens = await authApi.acceptInvite(token, firstName, lastName, password);
    setTokens(tokens.access_token, tokens.refresh_token);
    const me = await authApi.fetchMe();
    setUser(me);
    return me;
  }

  async function resetPassword(token, newPassword) {
    // Backend sets the password, revokes old sessions, and signs this one in.
    const tokens = await authApi.resetPassword(token, newPassword);
    setTokens(tokens.access_token, tokens.refresh_token);
    const me = await authApi.fetchMe();
    setUser(me);
    return me;
  }

  async function changePassword(currentPassword, newPassword) {
    // Backend revokes all sessions and returns a fresh pair for this one.
    const tokens = await authApi.changePassword(currentPassword, newPassword);
    setTokens(tokens.access_token, tokens.refresh_token);
  }

  async function signOut() {
    try {
      await authApi.logout();
    } catch {
      /* revoke best-effort */
    }
    clearTokens();
    clearGoogleToken();
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, booting, signIn, acceptInvite, resetPassword, signOut, setUser, changePassword }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
