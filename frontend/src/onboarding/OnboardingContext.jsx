import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext.jsx";
import { completeOnboarding } from "../api/onboarding.js";
import { buildSteps } from "./tourSteps.js";

const OnboardingContext = createContext(null);

// Phases: "idle" (nothing showing) → "welcome" (cinematic intro) → "tour"
// (spotlight walkthrough). Finishing or skipping returns to "idle" and records
// the guide as seen for the current role.
export function OnboardingProvider({ children }) {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [phase, setPhase] = useState("idle");
  const [stepIndex, setStepIndex] = useState(0);

  const role = user?.role;
  const steps = useMemo(() => (role ? buildSteps(role) : []), [role]);

  // Auto-launch the guide once per session when the stored "seen" role differs
  // from the current role (covers first login *and* a later role change). A ref
  // guards against re-triggering after we mark it complete.
  const autoHandledRef = useRef(false);
  useEffect(() => {
    if (!user) {
      autoHandledRef.current = false; // reset on logout
      return;
    }
    if (autoHandledRef.current) return;
    if (user.onboarding_seen_role !== user.role) {
      autoHandledRef.current = true;
      setPhase("welcome");
    }
  }, [user]);

  const go = useCallback(
    (index) => {
      const s = steps[index];
      setStepIndex(index);
      // Compare only the path (ignore query) so query-carrying routes like the
      // demo editor (/knowledge/new?demo=1) don't re-navigate every step.
      if (s?.route) {
        const routePath = s.route.split("?")[0];
        if (location.pathname !== routePath) navigate(s.route);
      }
    },
    [steps, navigate, location.pathname]
  );

  // Persist "seen for this role" and close. Optimistic + best-effort network.
  const persistSeen = useCallback(async () => {
    if (!user) return;
    if (user.onboarding_seen_role === user.role) return;
    setUser({ ...user, onboarding_seen_role: user.role });
    try {
      const fresh = await completeOnboarding();
      setUser(fresh);
    } catch {
      /* optimistic update already applied; ignore network failure */
    }
  }, [user, setUser]);

  const beginTour = useCallback(() => {
    setPhase("tour");
    go(0);
  }, [go]);

  // Replay from the help button — always start at the cinematic welcome.
  const start = useCallback(() => {
    setStepIndex(0);
    setPhase("welcome");
  }, []);

  const next = useCallback(() => {
    if (stepIndex >= steps.length - 1) {
      setPhase("idle");
      persistSeen();
    } else {
      go(stepIndex + 1);
    }
  }, [stepIndex, steps.length, go, persistSeen]);

  const prev = useCallback(() => {
    if (stepIndex > 0) go(stepIndex - 1);
  }, [stepIndex, go]);

  const skip = useCallback(() => {
    setPhase("idle");
    persistSeen();
  }, [persistSeen]);

  const value = {
    phase,
    role,
    steps,
    stepIndex,
    step: steps[stepIndex] || null,
    active: phase !== "idle",
    demoMode: phase === "tour", // pages inject placeholder data while true
    start,
    beginTour,
    next,
    prev,
    skip,
  };

  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}

export const useOnboarding = () => {
  const ctx = useContext(OnboardingContext);
  // Safe fallback so components (e.g. pages) can call it even if, in some
  // isolated render, the provider isn't mounted.
  return ctx || { demoMode: false, active: false, phase: "idle" };
};
