// Google Docs one-time import API.
import client from "./client";

export const googleAuthUrl = () =>
  client.get("/import/google/auth-url").then((r) => r.data.url);

export const googleDocs = (token) =>
  // Google token goes in a header, not the query string, so it never lands in
  // access logs / browser history.
  client.get("/import/google/documents", { headers: { "X-Google-Token": token } }).then((r) => r.data);

export const googlePreview = (token, fileId) =>
  client.post("/import/google/preview", { access_token: token, file_id: fileId }).then((r) => r.data);

export const googleCommit = (payload) =>
  client.post("/import/google/commit", payload).then((r) => r.data);
