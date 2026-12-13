// Discussion-thread comments for page-builder blocks.
import client from "./client";

export const listComments = (entityType, entityId) =>
  client
    .get("/comments", { params: { entity_type: entityType, entity_id: entityId } })
    .then((r) => r.data);

export const createComment = (payload) =>
  client.post("/comments", payload).then((r) => r.data);

export const deleteComment = (id) => client.delete(`/comments/${id}`);
