import { AnimatePresence } from "framer-motion";

import { useOnboarding } from "./OnboardingContext.jsx";
import WelcomeScreen from "./WelcomeScreen.jsx";
import TourOverlay from "./TourOverlay.jsx";

// Top-level onboarding surface. Mounted once inside the dashboard so it renders
// above the app and has access to routing + auth. Renders nothing when idle.
export default function OnboardingLayer() {
  const { phase } = useOnboarding();

  return (
    <AnimatePresence>
      {phase === "welcome" && <WelcomeScreen key="welcome" />}
      {phase === "tour" && <TourOverlay key="tour" />}
    </AnimatePresence>
  );
}
