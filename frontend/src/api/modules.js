// Knowledge-base modules (sections) API. Reading is scoped to what the user can
// access; create/edit/delete is Admin-only (enforced server-side).
import client from "./client";

export const listModules = () => client.get("/modules").then((r) => r.data);

// A single module including its page-builder `layout` (omitted from the list).
export const getModule = (id) => client.get(`/modules/${id}`).then((r) => r.data);

export const createModule = (payload) =>
  client.post("/modules", payload).then((r) => r.data);

export const updateModule = (id, payload) =>
  client.patch(`/modules/${id}`, payload).then((r) => r.data);

export const deleteModule = (id) => client.delete(`/modules/${id}`);

// Merge one KB card into another. `source`/`target` are { kind, ref } where
// kind is "module" (ref = slug) or "department" (ref = Department value).
export const mergeCards = (source, target) =>
  client.post("/modules/merge", { source, target }).then((r) => r.data);
