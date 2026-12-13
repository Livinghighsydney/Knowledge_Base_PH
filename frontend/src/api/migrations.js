// Migration job control (admin).
import client from "./client";

export const getMigration = (kind) =>
  client.get(`/migrations/${kind}`).then((r) => r.data);

export const startMigration = (kind, limit) =>
  client
    .post(`/migrations/${kind}/start`, null, { params: limit != null ? { limit } : {} })
    .then((r) => r.data);

export const pauseMigration = (kind) =>
  client.post(`/migrations/${kind}/pause`).then((r) => r.data);

export const resetMigration = (kind) =>
  client.post(`/migrations/${kind}/reset`).then((r) => r.data);

export const updateSessionCookie = (kind, cookie) =>
  client.post(`/migrations/${kind}/session-cookie`, { cookie }).then((r) => r.data);

// Reformat a single doc by pasting its Papyrs link (or a KB doc link/number).
export const reformatOne = (kind, ref) =>
  client.post(`/migrations/${kind}/reformat-one`, { ref }).then((r) => r.data);
