import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import { useOnboarding } from "./OnboardingContext.jsx";
import useTargetRect from "./useTargetRect.js";

const GAP = 16; // distance between the spotlight and the tooltip
const MARGIN = 12; // keep the tooltip this far from the viewport edge

// Given the target rect + measured tooltip size + desired placement, return the
// tooltip's clamped top-left corner in viewport coordinates.
function placeTooltip(rect, size, placement) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const { w, h } = size;
  let left;
  let top;

  if (!rect || placement === "center") {
    left = (vw - w) / 2;
    top = (vh - h) / 2;
  } else {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    switch (placement) {
      case "top":
        left = cx - w / 2;
        top = rect.top - GAP - h;
        break;
      case "left":
        left = rect.left - GAP - w;
        top = cy - h / 2;
        break;
      case "right":
        left = rect.left + rect.width + GAP;
        top = cy - h / 2;
        break;
      case "bottom":
      default:
        left = cx - w / 2;
        top = rect.top + rect.height + GAP;
        break;
    }
  }

  left = Math.max(MARGIN, Math.min(left, vw - w - MARGIN));
  top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN));
  return { left, top };
}

export default function TourOverlay() {
  const { step, stepIndex, steps, next, prev, skip } = useOnboarding();
  const pad = step?.padding ?? 8;
  const { rect, notFound } = useTargetRect(step?.target, [step?.id]);

  const cardRef = useRef(null);
  const [size, setSize] = useState({ w: 360, h: 220 });
  const interactive = !!step?.interactive;

  // Measure the tooltip so we can place & clamp it precisely.
  useLayoutEffect(() => {
    if (cardRef.current) {
      const r = cardRef.current.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    }
  }, [step?.id, step?.body]);

  // Real interaction: when a step opts in, advance once the user actually clicks
  // the highlighted element (which also performs the real action, e.g. opening
  // a menu or the module dialog). A short delay lets that action render first.
  useEffect(() => {
    if (!step?.advanceOnClick || !step?.target) return;
    let done = false;
    const handler = (e) => {
      if (done) return;
      const el = document.querySelector(step.target);
      if (el && el.contains(e.target)) {
        done = true;
        setTimeout(() => next(), 450);
      }
    };
    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.id]);

  if (!step) return null;

  const total = steps.length;
  const isLast = stepIndex >= total - 1;
  const isFirst = stepIndex === 0;

  // A spotlight rect exists only once we've locked onto a real element.
  const spot = rect
    ? {
        top: rect.top - pad,
        left: rect.left - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }
    : null;

  const placement = spot ? step.placement : "center";
  const pos = placeTooltip(spot, size, placement);

  // Interaction blocker. Normally one full-screen sheet. On an interactive step
  // we leave the spotlighted element clickable by framing it with four sheets
  // (top/left/right/bottom) so only the hole passes clicks through to the app.
  const vw = typeof window !== "undefined" ? window.innerWidth : 0;
  const vh = typeof window !== "undefined" ? window.innerHeight : 0;
  const frame =
    interactive && spot
      ? [
          { top: 0, left: 0, width: vw, height: Math.max(0, spot.top) },
          { top: spot.top, left: 0, width: Math.max(0, spot.left), height: spot.height },
          {
            top: spot.top,
            left: spot.left + spot.width,
            width: Math.max(0, vw - (spot.left + spot.width)),
            height: spot.height,
          },
          {
            top: spot.top + spot.height,
            left: 0,
            width: vw,
            height: Math.max(0, vh - (spot.top + spot.height)),
          },
        ]
      : null;

  return (
    <div className="ob-tour" role="dialog" aria-modal="true" aria-label="Guided tour">
      {/* Blocks interaction with the app beneath. Interactive steps frame the
          hole so the highlighted control stays clickable. */}
      {frame ? (
        frame.map((r, i) => (
          <div
            key={i}
            className="ob-tour__catch ob-tour__catch--frame"
            style={{ position: "absolute", top: r.top, left: r.left, width: r.width, height: r.height }}
          />
        ))
      ) : (
        <div className="ob-tour__catch" />
      )}

      {/* Spotlight: a rounded hole punched into the dim via a huge box-shadow. */}
      {spot ? (
        <motion.div
          className="ob-spotlight"
          initial={false}
          animate={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height }}
          transition={{ type: "spring", stiffness: 300, damping: 32 }}
        />
      ) : (
        // No target (centered step, or the element never appeared): plain dim.
        <div className="ob-tour__dim" />
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={step.id}
          ref={cardRef}
          className={`ob-card ob-card--${placement}`}
          style={{ top: pos.top, left: pos.left }}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="ob-card__progress">
            <span className="ob-card__count">
              Step {stepIndex + 1} of {total}
            </span>
            <div className="ob-card__dots">
              {steps.map((s, i) => (
                <span
                  key={s.id}
                  className={`ob-dot ${i === stepIndex ? "ob-dot--on" : ""} ${
                    i < stepIndex ? "ob-dot--done" : ""
                  }`}
                />
              ))}
            </div>
          </div>

          <h3 className="ob-card__title">{step.title}</h3>
          <p className="ob-card__body">{step.body}</p>
          {step.points && (
            <ul className="ob-card__points">
              {step.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {notFound && step.target && (
            <p className="ob-card__note">
              (This lives in the menu — the tour will point right at it once you open that section.)
            </p>
          )}
          {interactive && !notFound && (
            <p className="ob-card__try">
              <span className="ob-card__try-dot" />
              Go ahead — click the highlighted control to continue.
            </p>
          )}

          <div className="ob-card__actions">
            <button className="ob-card__skip" onClick={skip}>
              Skip tour
            </button>
            <div className="ob-card__nav">
              {!isFirst && (
                <button className="ob-btn ob-btn--ghost ob-btn--sm" onClick={prev}>
                  Back
                </button>
              )}
              <button className="ob-btn ob-btn--primary ob-btn--sm" onClick={next}>
                {isLast ? "Finish" : "Next"}
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
