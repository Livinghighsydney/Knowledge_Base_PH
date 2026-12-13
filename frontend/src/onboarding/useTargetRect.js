import { useEffect, useState } from "react";

// Tracks the viewport rect of the element matching `selector`, following it
// across scroll, resize, and layout shifts. Because a step often changes route
// first, the element may not exist yet — we poll on animation frames until it
// appears (or give up after `timeout`, reporting `notFound` so the overlay can
// fall back to a centered card).
//
// `selector = null` means "no target" (a centered step) — we report ready
// immediately with a null rect.
export default function useTargetRect(selector, deps = [], { timeout = 2500 } = {}) {
  const [rect, setRect] = useState(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!selector) {
      setRect(null);
      setNotFound(false);
      return;
    }

    let raf = 0;
    let cancelled = false;
    const started = performance.now();
    setNotFound(false);

    const measure = () => {
      if (cancelled) return;
      const el = document.querySelector(selector);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) {
          // Scroll it into view the first time we lock on.
          if (!rect) el.scrollIntoView({ block: "center", behavior: "smooth" });
          setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
          setNotFound(false);
          raf = requestAnimationFrame(measure); // keep following
          return;
        }
      }
      if (performance.now() - started > timeout) {
        setNotFound(true); // element never showed — let the overlay center itself
        return;
      }
      raf = requestAnimationFrame(measure);
    };

    raf = requestAnimationFrame(measure);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selector, ...deps]);

  return { rect, notFound };
}
