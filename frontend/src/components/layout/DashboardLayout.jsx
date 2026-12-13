import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

import Topbar from "./Topbar.jsx";
import OnboardingLayer from "../../onboarding/OnboardingLayer.jsx";

// Route-level transition. Purely presentational — the routed element and its
// data flow are untouched; we only fade/lift it as the pathname changes.
const transition = { duration: 0.34, ease: [0.22, 1, 0.36, 1] };

export default function DashboardLayout() {
  const location = useLocation();
  // Key on the top-level segment so navigating within /knowledge (or any section)
  // doesn't remount the page — only cross-section navigation triggers a transition.
  const animKey = "/" + (location.pathname.split("/")[1] || "");

  return (
    <div className="shell">
      <div className="shell__main">
        <Topbar />
        <main className="shell__content">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={animKey}
              initial={{ opacity: 0, y: 12, filter: "blur(5px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
              transition={transition}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <OnboardingLayer />
    </div>
  );
}
