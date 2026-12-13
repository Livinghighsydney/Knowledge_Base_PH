// Knowledge-store (Page) API calls.
import client from "./client";

export const listPages = (params = {}) =>
  client.get("/pages", { params }).then((r) => r.data);

// Category -> sub-category browse tree with counts, scoped to the caller's role.
export const getPageTree = () => client.get("/pages/tree").then((r) => r.data);

// Knowledge-base analytics for the Overview (role-scoped).
export const getPageStats = () => client.get("/pages/stats").then((r) => r.data);

// Distinct property suburbs (derived from the Properties branch of the tree).
export const getSuburbs = () =>
  getPageTree().then((tree) => {
    const props = tree.find((n) => n.category === "properties");
    return (props?.children || [])
      .map((c) => c.key)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  });

export const getPage = (id) => client.get(`/pages/${id}`).then((r) => r.data);

export const createPage = (data) => client.post("/pages", data).then((r) => r.data);

export const updatePage = (id, data) =>
  client.patch(`/pages/${id}`, data).then((r) => r.data);

export const deletePage = (id) => client.delete(`/pages/${id}`);

// Archive (hide but keep) / restore a page. Managers only (enforced server-side).
export const archivePage = (id) => client.post(`/pages/${id}/archive`).then((r) => r.data);
export const restorePage = (id) => client.post(`/pages/${id}/restore`).then((r) => r.data);

// Persist custom sort_order after drag-and-drop reorder. items = [{id, sort_order}, ...]
export const reorderPages = (items) => client.patch("/pages/reorder", items);

// Return the direct sub-pages of a page (one level deep, visibility-scoped).
export const listChildren = (pageId) =>
  client.get(`/pages/${pageId}/children`).then((r) => r.data);

// Promote all direct sub-pages to root pages before deleting/archiving a parent.
export const orphanChildren = (pageId) =>
  client.post(`/pages/${pageId}/orphan-children`);
