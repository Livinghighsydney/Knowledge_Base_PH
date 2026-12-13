import { motion } from "framer-motion";
import { REGION_NAME, REGION_STAT } from "../../constants/region.js";
import BrandMark from "../ui/BrandMark.jsx";

const item = {
  hidden: { opacity: 0, y: 22, filter: "blur(6px)" },
  show: (i) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { delay: 0.12 + i * 0.11, duration: 0.85, ease: [0.22, 1, 0.36, 1] },
  }),
};

// Floating glass orbs — pure decoration, adds depth behind the aurora.
const ORBS = [
  { className: "brand__orb brand__orb--a", dur: 13, delay: 0 },
  { className: "brand__orb brand__orb--b", dur: 17, delay: 1.4 },
  { className: "brand__orb brand__orb--c", dur: 21, delay: 0.7 },
];

export default function BrandPanel() {
  return (
    <aside className="brand grain">
      <div className="brand__mesh" />

      {ORBS.map((o) => (
        <motion.span
          key={o.className}
          className={o.className}
          aria-hidden="true"
          animate={{ y: [0, -26, 0], x: [0, 12, 0], scale: [1, 1.06, 1] }}
          transition={{
            duration: o.dur,
            delay: o.delay,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}

      <div className="brand__glyph">LH</div>

      <motion.div className="brand__inner" initial="hidden" animate="show">
        <motion.div className="brand__mark" variants={item} custom={0}>
          <span className="brand__mark-badge"><BrandMark size={24} /></span>
          <span className="brand__mark-name">Living High</span>
        </motion.div>

        <div className="brand__hero">
          <motion.h1 className="brand__headline" variants={item} custom={1}>
            The single source of
            <span className="brand__headline-accent"> truth</span> for every
            home we run.
          </motion.h1>
          <motion.p className="brand__lede" variants={item} custom={2}>
            One knowledge store powering the assistant, the dashboard, and the
            team behind co-living in {REGION_NAME}.
          </motion.p>
        </div>

        <motion.div className="brand__stats" variants={item} custom={3}>
          <div className="brand__stat">
            <span className="brand__stat-num">1</span>
            <span className="brand__stat-label">Source of truth</span>
          </div>
          <div className="brand__stat-div" />
          <div className="brand__stat">
            <span className="brand__stat-num">Live</span>
            <span className="brand__stat-label">Propagation</span>
          </div>
          <div className="brand__stat-div" />
          <div className="brand__stat">
            <span className="brand__stat-num">{REGION_STAT}</span>
            <span className="brand__stat-label">Co-living</span>
          </div>
        </motion.div>
      </motion.div>

      <div className="brand__footer">© {new Date().getFullYear()} Living High · Alter Technologies</div>
    </aside>
  );
}
