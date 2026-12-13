// Axios instance with automatic access-token attach + refresh rotation.
import axios from "axios";

import { API_BASE } from "./config";
import { refreshTokens } from "./session";
import { clearTokens, getAccess, getRefresh } from "./tokens";

const BASE = API_BASE;

const client = axios.create({ baseURL: BASE });

client.interceptors.request.use((config) => {
  const token = getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { response, config } = error;

    if (response?.status === 401 && getRefresh() && !config._retry) {
      config._retry = true;
      try {
        // Shared, coalesced refresh (see session.js) — never a second refresh
        // racing this one.
        const access = await refreshTokens();
        config.headers.Authorization = `Bearer ${access}`;
        return client(config);
      } catch (err) {
        clearTokens();
        if (window.location.pathname !== "/login") {
          window.location.assign("/login");
        }
        return Promise.reject(err);
      }
    }
    return Promise.reject(error);
  }
);

export default client;
