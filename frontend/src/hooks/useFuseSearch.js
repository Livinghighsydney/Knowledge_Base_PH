import { useMemo } from "react";
import Fuse from "fuse.js";

const FUSE_OPTIONS = {
  keys: [
    { name: "title",    weight: 0.8 },
    { name: "suburb",   weight: 0.2 },
  ],
  threshold:          0.35,   // 0 = exact, 1 = match anything
  minMatchCharLength: 2,
  includeScore:       false,
};

/**
 * Client-side fuzzy search over an already-fetched `docs` array.
 *
 * Builds a Fuse index once when `docs` changes (typically once per category
 * load). Every keystroke is O(n) in-memory — no debounce, no server round-trip.
 *
 * Returns:
 *  - `null`  when query is blank (caller shows normal browse view)
 *  - `[]`    when nothing matched
 *  - `Page[]` matching items, ranked by Fuse score
 */
export function useFuseSearch(docs, query) {
  const fuse = useMemo(
    () => (docs ? new Fuse(docs, FUSE_OPTIONS) : null),
    [docs],
  );

  return useMemo(() => {
    const q = query.trim();
    if (!q || !fuse) return null;
    return fuse.search(q).map((r) => r.item);
  }, [fuse, query]);
}
