import { useMemo } from "react";
import { motion } from "framer-motion";

import { useAuth } from "../context/AuthContext.jsx";
import BrandMark from "../components/ui/BrandMark.jsx";
import { useOnboarding } from "./OnboardingContext.jsx";
import { ROLE_LABEL, ROLE_TAGLINE, ROLE_HIGHLIGHTS } from "./roles.js";

const nameFromEmail = (email = "") => email.split("@")[0].replace(/[._-]+/g, " ");

// A handful of drifting motes for depth — purely decorative.
const MOTES = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  x: (i * 67) % 100,
  y: (i * 37) % 100,
  size: 3 + ((i * 7) % 9),
  delay: (i % 7) * 0.4,
  dur: 6 + (i % 5),
}));

export default function WelcomeScreen() {
  const { user } = useAuth();
  const { role, beginTour, skip } = useOnboarding();

  const name =
    user?.first_name || user?.username || nameFromEmail(user?.email) || "there";
  const roleLabel = ROLE_LABEL[role] || "Team member";
  const tagline = ROLE_TAGLINE[role] || "";
  const highlights = useMemo(() => ROLE_HIGHLIGHTS[role] || [], [role]);

  return (
    <motion.div
      className="ob-welcome"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="ob-welcome__bg" aria-hidden="true">
        <span className="ob-welcome__glow ob-welcome__glow--a" />
        <span className="ob-welcome__glow ob-welcome__glow--b" />
        {MOTES.map((m) => (
          <motion.span
            key={m.id}
            className="ob-mote"
            style={{ left: `${m.x}%`, top: `${m.y}%`, width: m.size, height: m.size }}
            animate={{ y: [0, -26, 0], opacity: [0, 0.7, 0] }}
            transition={{ duration: m.dur, delay: m.delay, repeat: Infinity, ease: "easeInOut" }}
          />
        ))}
      </div>

      <motion.div
        className="ob-welcome__card"
        initial={{ opacity: 0, y: 26, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
      >
        <motion.div
          className="ob-welcome__badge"
          initial={{ scale: 0.6, opacity: 0, rotate: -12 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.25 }}
        >
          <BrandMark size={34} />
        </motion.div>

        <motion.p
          className="ob-welcome__eyebrow"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          Welcome to Living High Operations
        </motion.p>

        <motion.h1
          className="ob-welcome__title"
          initial={{ opacity: 0, y: 12, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.5 }}
        >
          Hello, <span className="ob-welcome__name">{name}</span>.
        </motion.h1>

        <motion.div
          className="ob-welcome__rolechip"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.65 }}
        >
          You're signed in as <strong>{roleLabel}</strong>
        </motion.div>

        {tagline && (
          <motion.p
            className="ob-welcome__tagline"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.78 }}
          >
            {tagline}
          </motion.p>
        )}

        <motion.ul className="ob-welcome__list">
          {highlights.map((h, i) => (
            <motion.li
              key={h}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.9 + i * 0.1 }}
            >
              <span className="ob-welcome__tick">✦</span>
              {h}
            </motion.li>
          ))}
        </motion.ul>

        <motion.div
          className="ob-welcome__actions"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9 + highlights.length * 0.1 + 0.15 }}
        >
          <button className="ob-btn ob-btn--primary" onClick={beginTour}>
            Take the tour
          </button>
          <button className="ob-btn ob-btn--ghost" onClick={skip}>
            Skip for now
          </button>
        </motion.div>

        <motion.p
          className="ob-welcome__foot"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.4 }}
        >
          Takes about a minute — you can replay it anytime from the help button.
        </motion.p>
      </motion.div>
    </motion.div>
  );
}
