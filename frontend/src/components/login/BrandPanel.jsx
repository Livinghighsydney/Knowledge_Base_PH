import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  LOCALE,
  REGION_GREETING,
  REGION_NAME,
  REGION_STAT,
  TIMEZONE,
  TIMEZONE_LABEL,
} from "../../constants/region.js";
import BrandMark from "../ui/BrandMark.jsx";
import RegionBadge from "../ui/RegionBadge.jsx";

const item = {
  hidden: { opacity: 0, y: 22, filter: "blur(6px)" },
  show: (i) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { delay: 0.12 + i * 0.11, duration: 0.85, ease: [0.22, 1, 0.36, 1] },
  }),
};

// ── Sun: eight ray groups (a long ray flanked by two short ones) ───────────
const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function Sun() {
  return (
    <svg className="brand__sun" viewBox="-100 -100 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="sun-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffe680" />
          <stop offset="55%" stopColor="var(--region-gold, #FCD116)" />
          <stop offset="100%" stopColor="#f2a516" />
        </radialGradient>
        <linearGradient id="sun-ray" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="var(--region-gold, #FCD116)" />
          <stop offset="100%" stopColor="var(--region-gold, #FCD116)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="brand__sun-rays">
        {RAY_ANGLES.map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <polygon points="-5,-40 5,-40 0,-97" fill="url(#sun-ray)" />
            <polygon points="-3,-40 3,-40 0,-78" fill="url(#sun-ray)" transform="rotate(-11)" />
            <polygon points="-3,-40 3,-40 0,-78" fill="url(#sun-ray)" transform="rotate(11)" />
          </g>
        ))}
      </g>
      <circle r="34" fill="url(#sun-core)" />
    </svg>
  );
}

// ── Stars: three five-point stars, twinkling out of step ───────────────────
const STAR_PATH =
  "M0,-10 L2.35,-3.24 L9.51,-3.09 L3.8,1.24 L5.88,8.09 L0,4 L-5.88,8.09 L-3.8,1.24 L-9.51,-3.09 L-2.35,-3.24 Z";
const STARS = [
  { className: "brand__star brand__star--a", delay: 0 },
  { className: "brand__star brand__star--b", delay: 1.3 },
  { className: "brand__star brand__star--c", delay: 2.4 },
];

// ── Skyline: two layers of towers with a few lit windows ───────────────────
// Deterministic pseudo-random so the skyline is the same on every load.
function buildSkyline(seed, count, minH, maxH) {
  let s = seed;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const towers = [];
  let x = 0;
  const unit = 1000 / count;
  for (let i = 0; i < count; i += 1) {
    const w = unit * (0.55 + rand() * 0.6);
    const h = minH + rand() * (maxH - minH);
    towers.push({ x, w, h, spire: rand() > 0.82 });
    x += w + unit * 0.08;
  }
  // Stretch so the last tower reaches the right edge.
  const k = 1000 / x;
  towers.forEach((t) => { t.x *= k; t.w *= k; });
  return { towers, rand };
}

function Skyline() {
  const back = buildSkyline(7, 26, 40, 120).towers;
  const { towers: front, rand } = buildSkyline(19, 18, 30, 150);
  const windows = [];
  front.forEach((t) => {
    const cols = Math.max(1, Math.floor((t.w - 6) / 8));
    const rows = Math.floor(t.h / 14);
    for (let r = 1; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (rand() > 0.94) {
          windows.push({ x: t.x + 4 + c * 8, y: 200 - t.h + r * 14 });
        }
      }
    }
  });
  return (
    <svg className="brand__skyline" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
      <g className="brand__skyline-back">
        {back.map((t, i) => (
          <rect key={i} x={t.x} y={200 - t.h} width={t.w} height={t.h} rx="1.5" />
        ))}
      </g>
      <g className="brand__skyline-front">
        {front.map((t, i) => (
          <g key={i}>
            <rect x={t.x} y={200 - t.h} width={t.w} height={t.h} rx="1.5" />
            {t.spire && <rect x={t.x + t.w / 2 - 1} y={200 - t.h - 18} width="2" height="18" />}
          </g>
        ))}
      </g>
      <g className="brand__windows">
        {windows.map((w, i) => (
          <rect key={i} x={w.x} y={w.y} width="2.5" height="4" rx="0.5" />
        ))}
      </g>
    </svg>
  );
}

// ── Live local clock ───────────────────────────────────────────────────────
function useLocalTime() {
  const fmt = () => ({
    time: new Intl.DateTimeFormat(LOCALE, { timeZone: TIMEZONE, hour: "numeric", minute: "2-digit" }).format(new Date()),
    day: new Intl.DateTimeFormat(LOCALE, { timeZone: TIMEZONE, weekday: "short", day: "numeric", month: "short" }).format(new Date()),
  });
  const [now, setNow] = useState(fmt);
  useEffect(() => {
    const id = setInterval(() => setNow(fmt()), 15000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function BrandPanel() {
  const now = useLocalTime();

  return (
    <aside className="brand grain">
      <div className="brand__sky" />
      <div className="brand__glow" />
      <Sun />
      {STARS.map((s) => (
        <motion.svg
          key={s.className}
          className={s.className}
          viewBox="-11 -11 22 22"
          aria-hidden="true"
          animate={{ opacity: [0.35, 1, 0.35], scale: [0.9, 1.08, 0.9] }}
          transition={{ duration: 3.6, delay: s.delay, repeat: Infinity, ease: "easeInOut" }}
        >
          <path d={STAR_PATH} />
        </motion.svg>
      ))}
      <Skyline />

      <motion.div className="brand__inner" initial="hidden" animate="show">
        <motion.div className="brand__mark" variants={item} custom={0}>
          <span className="brand__mark-badge"><BrandMark size={24} /></span>
          <span className="brand__mark-name">Living High</span>
          <RegionBadge size="sm" />
        </motion.div>

        <div className="brand__hero">
          {REGION_GREETING && (
            <motion.p className="brand__greeting" variants={item} custom={1}>
              <span className="brand__greeting-dot" />
              {REGION_GREETING}! Welcome to the team hub
            </motion.p>
          )}
          <motion.h1 className="brand__headline" variants={item} custom={2}>
            The single source of
            <span className="brand__headline-accent"> truth</span> for every
            home we run.
          </motion.h1>
          <motion.p className="brand__lede" variants={item} custom={3}>
            One knowledge store powering the assistant, the dashboard, and the
            team behind co-living in {REGION_NAME}.
          </motion.p>
        </div>

        <motion.div className="brand__stats" variants={item} custom={4}>
          <div className="brand__stat">
            <span className="brand__stat-num brand__stat-num--clock">
              <span className="brand__live" aria-hidden="true" />
              {now.time}
            </span>
            <span className="brand__stat-label">{TIMEZONE_LABEL} · {now.day}</span>
          </div>
          <div className="brand__stat-div" />
          <div className="brand__stat">
            <span className="brand__stat-num">1</span>
            <span className="brand__stat-label">Source of truth</span>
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
