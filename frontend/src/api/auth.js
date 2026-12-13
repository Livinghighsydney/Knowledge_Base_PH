// Auth API calls.
import axios from "axios";

import { API_BASE } from "./config";
import client from "./client";
import { getRefresh } from "./tokens";

const BASE = API_BASE;

// Login uses OAuth2 form encoding; `username` carries the email.
export async function login(email, password) {
  const body = new URLSearchParams({ username: email, password });
  const { data } = await axios.post(`${BASE}/auth/login`, body);
  return data; // { access_token, refresh_token, token_type }
}

export const fetchMe = () => client.get("/auth/me").then((r) => r.data);

export const acceptInvite = (token, firstName, lastName, password) =>
  axios
    .post(`${BASE}/auth/accept-invite`, {
      token,
      first_name: firstName,
      last_name: lastName,
      password,
    })
    .then((r) => r.data);

// Request a password-reset email. Resolves the same way whether or not the
// address maps to an account (the backend won't reveal which).
export const forgotPassword = (email) =>
  axios.post(`${BASE}/auth/forgot-password`, { email }).then((r) => r.data);

// Complete a reset with the emailed token; returns a fresh token pair.
export const resetPassword = (token, newPassword) =>
  axios
    .post(`${BASE}/auth/reset-password`, { token, new_password: newPassword })
    .then((r) => r.data);

export const logout = () =>
  client.post("/auth/logout", { refresh_token: getRefresh() });

// Change own password. Returns a fresh token pair (other sessions are revoked).
export const changePassword = (currentPassword, newPassword) =>
  client
    .post("/auth/change-password", {
      current_password: currentPassword,
      new_password: newPassword,
    })
    .then((r) => r.data);
