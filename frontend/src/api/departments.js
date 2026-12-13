// Department sections API — editable presentation of the fixed department
// taxonomy (label, icon, access, hidden). Reading is open to any authenticated
// user; editing/hiding is Admin-only (enforced server-side).
import client from "./client";

export const listDepartments = () => client.get("/departments").then((r) => r.data);

// A single department's merged config including its page-builder `layout`.
export const getDepartment = (value) =>
  client.get(`/departments/${value}`).then((r) => r.data);

export const updateDepartment = (value, payload) =>
  client.patch(`/departments/${value}`, payload).then((r) => r.data);

// Soft delete — hides the tile (the underlying enum value is kept).
export const deleteDepartment = (value) => client.delete(`/departments/${value}`);
