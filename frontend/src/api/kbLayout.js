import client from "./client";

export const getKBLayout = () => client.get("/kb-layout").then((r) => r.data);
export const saveKBLayout = (items) =>
  client.put("/kb-layout", { items }).then((r) => r.data);
