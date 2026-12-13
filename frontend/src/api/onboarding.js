// Onboarding guide API. The backend stores, per user, the authority role for
// which the guided tour was last completed (User.onboarding_seen_role). The
// guide auto-launches whenever that differs from the current role.
import client from "./client";

// Mark the guide as seen for the current user's role. Returns the fresh user.
export const completeOnboarding = () =>
  client.post("/users/me/onboarding").then((r) => r.data);
