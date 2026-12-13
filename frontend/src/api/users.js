// Users API calls (admin/manager scope).
import client from "./client";

export const listUsers = () => client.get("/users").then((r) => r.data);

// Current user's own profile (any authenticated user).
export const getMyProfile = () => client.get("/users/me").then((r) => r.data);

// Partial profile update — send only changed fields. Empty string clears
// username/avatar_url.
export const updateMyProfile = (payload) =>
  client.patch("/users/me", payload).then((r) => r.data);

// Upload an avatar image to the avatars/ storage folder → returns public URL.
export const uploadAvatar = (file) => {
  const form = new FormData();
  form.append("file", file);
  return client
    .post("/users/me/avatar", form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data.url);
};

export const inviteUser = (email, role, teams = []) =>
  client.post("/users/invite", { email, role, teams }).then((r) => r.data);

export const resendInvite = (id) =>
  client.post(`/users/${id}/resend-invite`).then((r) => r.data);

export const changeUserRole = (id, role) =>
  client.patch(`/users/${id}/role`, { role }).then((r) => r.data);

// GM/Admin: set which teams a user belongs to (controls team-doc access).
export const setUserTeams = (id, teams) =>
  client.patch(`/users/${id}/teams`, { teams }).then((r) => r.data);

// Admin: permanently delete a user account. Irreversible.
export const deleteUser = (id) => client.delete(`/users/${id}`);
