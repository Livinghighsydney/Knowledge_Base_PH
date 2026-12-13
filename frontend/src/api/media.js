// Media upload for the rich-text editor. Returns { url, content_type }.
import client from "./client";
import { API_BASE } from "./config.js";

// Wrap a storage URL through our backend proxy so files open on our domain
// and work even when the storage provider blocks direct delivery (e.g.
// Cloudinary blocks raw PDF downloads by default).
export const proxyFileUrl = (href) => {
  if (!href) return "#";
  if (href.includes("/media/file?src=")) return href; // already proxied
  return `${API_BASE}/media/file?src=${encodeURIComponent(href)}`;
};

export const uploadMedia = (file) => {
  const form = new FormData();
  form.append("file", file);
  return client
    .post("/media/upload", form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
};
