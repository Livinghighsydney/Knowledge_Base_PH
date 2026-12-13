import { useEffect, useRef, useState } from "react";

const INITIAL = 50;
const BATCH   = 50;

/**
 * Renders a large flat list in batches to keep the DOM lean.
 *
 * Returns `visible` (the current slice), `hasMore` (whether there is more to
 * load), and `sentinelRef` (attach to an element at the bottom of the list —
 * when it enters the viewport the next batch is revealed automatically).
 *
 * Pass `items = null` while loading; the hook returns null for `visible` so
 * callers can show their own loading state unchanged.
 */
export function useProgressiveList(items) {
  const [count, setCount]   = useState(INITIAL);
  const sentinelRef          = useRef(null);

  // Reset when the source list swaps out (category navigation, etc.)
  useEffect(() => {
    setCount(INITIAL);
  }, [items]);

  // Attach / re-attach IntersectionObserver after each batch loads.
  // Deps include `count` so the effect re-evaluates after each increment and
  // short-circuits once every item is visible.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !items || count >= items.length) return;

    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setCount((c) => c + BATCH); },
      { rootMargin: "300px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [items, count]);

  if (!items) return { visible: null, hasMore: false, sentinelRef };

  return {
    visible:  items.slice(0, count),
    hasMore:  count < items.length,
    sentinelRef,
  };
}
