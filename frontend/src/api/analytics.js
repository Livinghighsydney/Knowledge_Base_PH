import client from "./client";

export const recordPageView = (pageId) =>
  client
    .post("/analytics/view", { page_id: pageId, duration_sec: null })
    .catch(() => {}); // fire-and-forget — never surface errors to the user

export const getAnalyticsSummary = (rangeDays = 7) =>
  client.get("/analytics/summary", { params: { range: rangeDays } }).then((r) => r.data);
