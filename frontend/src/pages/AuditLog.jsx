import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import { listAudit, openAuditStream } from "../api/audit.js";
import { listUsers } from "../api/users.js";
import { useOnboarding } from "../onboarding/OnboardingContext.jsx";
import { DEMO_AUDIT } from "../onboarding/demoData.js";
import Avatar from "../components/ui/Avatar.jsx";
import {
  ACTION_OPTIONS,
  ENTITY_OPTIONS,
  actionMeta,
  diffFields,
  entityLabel,
} from "../constants/audit.js";

const PAGE_SIZE = 50;
const EMPTY_FILTERS = {
  actor_id: "",
  action: "",
  entity_type: "",
  search: "",
  date_from: "",
  date_to: "",
};

const fmtWhen = (iso) => {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// Client-side mirror of the server filters — used to decide whether a live
// entry belongs in the currently-viewed (newest) page.
function matchesFilters(entry, f) {
  if (f.actor_id && String(entry.actor?.id) !== String(f.actor_id)) return false;
  if (f.action && entry.action !== f.action) return false;
  if (f.entity_type && entry.entity_type !== f.entity_type) return false;
  if (f.search) {
    const s = f.search.toLowerCase();
    const hay = `${entry.entity_id || ""} ${entry.action} ${entry.actor?.email || ""}`.toLowerCase();
    if (!hay.includes(s)) return false;
  }
  const t = new Date(entry.created_at).getTime();
  if (f.date_from && t < new Date(f.date_from).getTime()) return false;
  if (f.date_to && t > new Date(f.date_to).getTime()) return false;
  return true;
}

export default function AuditLog() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState({ items: [], total: 0, limit: PAGE_SIZE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [expanded, setExpanded] = useState(() => new Set());
  const [freshIds, setFreshIds] = useState(() => new Set());
  const [live, setLive] = useState("off");

  // Refs so the long-lived WS callback always sees the latest filters/offset.
  const filtersRef = useRef(filters);
  const offsetRef = useRef(offset);
  filtersRef.current = filters;
  offsetRef.current = offset;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAudit({ ...filters, limit: PAGE_SIZE, offset });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [filters, offset]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    listUsers().then(setUsers).catch(() => setUsers([]));
  }, []);

  // Debounce the search box into the active filter set.
  useEffect(() => {
    const id = setTimeout(() => {
      setOffset(0);
      setFilters((f) => ({ ...f, search: searchInput.trim() }));
    }, 350);
    return () => clearTimeout(id);
  }, [searchInput]);

  // Live feed — prepend matching entries when viewing the newest page.
  useEffect(() => {
    const stop = openAuditStream(
      (entry) => {
        if (offsetRef.current !== 0) return; // don't disturb an older page
        if (!matchesFilters(entry, filtersRef.current)) return;
        setData((prev) => {
          if (prev.items.some((e) => e.id === entry.id)) return prev;
          const items = [entry, ...prev.items].slice(0, PAGE_SIZE);
          return { ...prev, items, total: prev.total + 1 };
        });
        setFreshIds((prev) => new Set(prev).add(entry.id));
        setTimeout(
          () =>
            setFreshIds((prev) => {
              const next = new Set(prev);
              next.delete(entry.id);
              return next;
            }),
          2600
        );
      },
      { onStatus: setLive }
    );
    return stop;
  }, []);

  const setFilter = (key, value) => {
    setOffset(0);
    setFilters((f) => ({ ...f, [key]: value }));
  };

  const resetFilters = () => {
    setOffset(0);
    setSearchInput("");
    setFilters(EMPTY_FILTERS);
  };

  const toggleExpand = (id) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const hasFilters = useMemo(
    () => Object.values(filters).some(Boolean),
    [filters]
  );

  // During the guided tour, surface sample entries so the log isn't empty.
  const { demoMode } = useOnboarding();

  const { items, total } = data;
  const rows = demoMode ? DEMO_AUDIT : items;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);
  const canPrev = offset > 0;
  const canNext = offset + PAGE_SIZE < total;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2 className="page-head__title">Audit log</h2>
          <p className="page-head__sub">
            Every mutating action — who did what, before and after. Immutable and
            manager-only.
          </p>
        </div>
        <span className={`audit-live audit-live--${live}`} data-tour="audit-live">
          <span className="audit-live__dot" />
          {live === "live" ? "Live" : live === "reconnecting" ? "Reconnecting…" : "Offline"}
        </span>
      </div>

      {/* Filter bar */}
      <div className="audit-filters" data-tour="audit-filters">
        <input
          className="audit-input audit-input--search"
          type="search"
          placeholder="Search actor, action, or entity id…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <select
          className="audit-input"
          value={filters.actor_id}
          onChange={(e) => setFilter("actor_id", e.target.value)}
        >
          <option value="">All actors</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name ? `${u.full_name} · ${u.email}` : u.email}
            </option>
          ))}
        </select>
        <select
          className="audit-input"
          value={filters.action}
          onChange={(e) => setFilter("action", e.target.value)}
        >
          <option value="">All actions</option>
          {ACTION_OPTIONS.map((a) => (
            <option key={a} value={a}>
              {actionMeta(a).label}
            </option>
          ))}
        </select>
        <select
          className="audit-input"
          value={filters.entity_type}
          onChange={(e) => setFilter("entity_type", e.target.value)}
        >
          <option value="">All entities</option>
          {ENTITY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <input
          className="audit-input audit-input--date"
          type="date"
          title="From date"
          value={filters.date_from}
          onChange={(e) =>
            setFilter("date_from", e.target.value ? `${e.target.value}T00:00:00` : "")
          }
        />
        <input
          className="audit-input audit-input--date"
          type="date"
          title="To date"
          value={filters.date_to}
          onChange={(e) =>
            setFilter("date_to", e.target.value ? `${e.target.value}T23:59:59` : "")
          }
        />
        {hasFilters && (
          <button className="audit-clear" onClick={resetFilters}>
            Clear
          </button>
        )}
      </div>

      {/* List */}
      <div className="audit-list" data-tour="audit-list">
        <div className="audit-list__head">
          <span>Actor</span>
          <span>Action</span>
          <span>Entity</span>
          <span>When</span>
          <span />
        </div>

        {loading && !demoMode ? (
          <div className="audit-empty">Loading audit trail…</div>
        ) : rows.length === 0 ? (
          <div className="audit-empty">
            {hasFilters ? "No entries match these filters." : "No activity recorded yet."}
          </div>
        ) : (
          rows.map((e) => {
            const meta = actionMeta(e.action);
            const isOpen = expanded.has(e.id);
            const rows = diffFields(e.before, e.after);
            return (
              <div
                key={e.id}
                className={`audit-row ${freshIds.has(e.id) ? "audit-row--fresh" : ""}`}
              >
                <button
                  className="audit-row__main"
                  onClick={() => toggleExpand(e.id)}
                  aria-expanded={isOpen}
                >
                  <span className="audit-actor">
                    <Avatar
                      src={e.actor?.avatar_url}
                      name={e.actor?.name}
                      email={e.actor?.email}
                      size={34}
                    />
                    <span className="audit-actor__info">
                      <span className="audit-actor__name">
                        {e.actor?.name || e.actor?.email || "System"}
                      </span>
                      {e.actor?.name && (
                        <span className="audit-actor__email">{e.actor.email}</span>
                      )}
                    </span>
                  </span>
                  <span>
                    <span className={`audit-badge audit-badge--${meta.tone}`}>
                      {meta.label}
                    </span>
                  </span>
                  <span className="audit-entity">
                    {entityLabel(e.entity_type)}
                    {e.entity_id != null && <span className="audit-entity__id"> #{e.entity_id}</span>}
                  </span>
                  <span className="audit-when">{fmtWhen(e.created_at)}</span>
                  <span className={`audit-chevron ${isOpen ? "audit-chevron--open" : ""}`}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      className="audit-detail"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="audit-detail__inner">
                        {rows.length === 0 ? (
                          <p className="audit-detail__none">No field-level changes recorded.</p>
                        ) : (
                          <div className="audit-diff">
                            <div className="audit-diff__head">
                              <span>Field</span>
                              <span>Before</span>
                              <span>After</span>
                            </div>
                            {rows.map((r) => (
                              <div key={r.field} className={`audit-diff__row audit-diff__row--${r.kind}`}>
                                <span className="audit-diff__field">{r.field}</span>
                                <span className="audit-diff__from">{r.from}</span>
                                <span className="audit-diff__to">{r.to}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {total > 0 && (
        <div className="audit-pager">
          <span className="audit-pager__count">
            {from}–{to} of {total}
          </span>
          <div className="audit-pager__btns">
            <button
              className="audit-pager__btn"
              disabled={!canPrev}
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            >
              Previous
            </button>
            <button
              className="audit-pager__btn"
              disabled={!canNext}
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
