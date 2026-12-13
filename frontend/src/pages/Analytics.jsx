import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { getAnalyticsSummary } from "../api/analytics.js";
import Avatar from "../components/ui/Avatar.jsx";
import { TIMEZONE_LABEL } from "../constants/region.js";

// ── Helpers ──────────────────────────────────────────────────────────────────

const initials = (name, email) => {
  if (name) return name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return email ? email[0].toUpperCase() : "?";
};

const ago = (iso) => {
  if (!iso) return null;
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${Math.max(m, 1)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};


const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const RANGES = [
  { k: 1, l: "Today" },
  { k: 7, l: "7 days" },
  { k: 30, l: "30 days" },
];

// Hours 0–6 and 21–23 are off-hours in the region time zone (see region.js).
const isOffHour = (h) => h < 7 || h >= 21;

// ── Sparkline area chart (SVG, no library) ───────────────────────────────────

function SparkArea({ data, color = "var(--blue-500)" }) {
  if (!data || data.length === 0) return null;
  const W = 500, H = 120, PX = 4, PY = 10;
  const max = Math.max(1, ...data.map((d) => d.views));
  const pts = data.map((d, i) => ({
    x: PX + (i / Math.max(1, data.length - 1)) * (W - 2 * PX),
    y: PY + (1 - d.views / max) * (H - 2 * PY),
  }));
  const lineD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${H - PY} L${pts[0].x.toFixed(1)},${H - PY} Z`;
  const gradId = `spark-${color.replace(/[^a-z]/gi, "")}`;

  // Show at most 8 x-axis labels evenly distributed
  const step = Math.ceil(data.length / 8);
  const labelIdxs = data.map((_, i) => i).filter((i) => i % step === 0 || i === data.length - 1);

  return (
    <svg viewBox={`0 0 ${W} ${H + 20}`} style={{ width: "100%", height: "100%" }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Grid lines */}
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line
          key={f}
          x1={PX} y1={PY + (1 - f) * (H - 2 * PY)}
          x2={W - PX} y2={PY + (1 - f) * (H - 2 * PY)}
          stroke="var(--line)" strokeWidth="1"
        />
      ))}
      {/* Area fill */}
      <path d={areaD} fill={`url(#${gradId})`} />
      {/* Line */}
      <path d={lineD} stroke={color} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* X-axis labels */}
      {labelIdxs.map((i) => (
        <text
          key={i}
          x={pts[i].x}
          y={H + 16}
          textAnchor="middle"
          fontSize="10"
          fill="var(--text-faint)"
          fontFamily="var(--font-body)"
        >
          {data[i].label}
        </text>
      ))}
    </svg>
  );
}

// ── KPI card ──────────────────────────────────────────────────────────────────

function KpiCard({ icon, label, value, sub, tone }) {
  const tones = {
    blue: { bg: "rgba(59,120,236,0.09)", color: "var(--blue-600)", subColor: "var(--blue-700)" },
    amber: { bg: "var(--warn-soft)", color: "var(--warn)", subColor: "var(--warn)" },
    red:   { bg: "var(--danger-soft)", color: "var(--danger)", subColor: "var(--danger-deep)" },
    slate: { bg: "var(--slate-100)", color: "var(--slate-600)", subColor: "var(--text-muted)" },
    teal:  { bg: "var(--success-soft)", color: "var(--success)", subColor: "var(--success)" },
  };
  const t = tones[tone] || tones.slate;
  return (
    <div className="an-kpi">
      <div className="an-kpi__icon" style={{ background: t.bg, color: t.color }}>
        {icon}
      </div>
      <p className="an-kpi__value">{typeof value === "number" ? value.toLocaleString() : value}</p>
      <p className="an-kpi__label">{label}</p>
      {sub && <p className="an-kpi__sub" style={{ color: t.subColor }}>{sub}</p>}
    </div>
  );
}

// ── Section title ─────────────────────────────────────────────────────────────

function SectionHead({ title, sub }) {
  return (
    <div className="an-section-head">
      <span className="an-section-head__title">{title}</span>
      {sub && <span className="an-section-head__sub">{sub}</span>}
    </div>
  );
}

// ── Feed item ─────────────────────────────────────────────────────────────────

function FeedRow({ item, onPerson, hidePerson }) {
  const { user, page, viewed_at, off_hours } = item;
  const displayName = user.name || user.email;
  return (
    <li className={`an-feed-item ${page.sensitive ? "an-feed-item--sensitive" : ""}`}>
      {!hidePerson && (
        <button className="an-feed-item__av" onClick={() => onPerson?.(user.id)}>
          <Avatar src={user.avatar_url} name={user.name} email={user.email} size={30} />
        </button>
      )}
      <div className="an-feed-item__body">
        {!hidePerson && (
          <button className="an-feed-item__who" onClick={() => onPerson?.(user.id)}>
            {displayName}
          </button>
        )}
        <span className="an-feed-item__doc">{page.title}</span>
        <div className="an-feed-item__meta">
          {page.module_label && <span>{page.module_label}</span>}
          <span className="an-feed-item__time">{ago(viewed_at)}</span>

          {page.sensitive && (
            <span className="an-tag an-tag--red">
              <LockIcon size={11} /> Sensitive
            </span>
          )}
          {off_hours && (
            <span className="an-tag an-tag--amber">
              <MoonIcon size={11} /> Off-hours
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

// ── Person drawer ─────────────────────────────────────────────────────────────

function PersonDrawer({ personId, people, feed, onClose }) {
  const person = people.find((p) => p.id === personId);
  const personFeed = feed.filter((f) => f.user.id === personId);
  const displayName = person?.name || person?.email || "";

  const byModule = useMemo(() => {
    if (!personFeed.length) return [];
    const m = {};
    personFeed.forEach((f) => {
      const key = f.page.module_label || f.page.category || "Other";
      m[key] = (m[key] || 0) + 1;
    });
    const total = personFeed.length;
    return Object.entries(m)
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({ label, count, pct: (count / total) * 100 }));
  }, [personFeed]);

  return (
    <AnimatePresence>
      {personId !== null && (
        <>
          <motion.div
            className="an-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.aside
            className="an-drawer"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            {person && (
              <>
                <div className="an-drawer__head">
                  <Avatar src={person.avatar_url} name={person.name} email={person.email} size={48} />
                  <div>
                    <p className="an-drawer__name">{displayName}</p>
                    <p className="an-drawer__meta">{person.email}</p>
                  </div>
                  <button className="an-drawer__close" onClick={onClose} aria-label="Close">
                    <CloseIcon />
                  </button>
                </div>
                <div className="an-drawer__stats">
                  <div className="an-drawer__stat">
                    <span className="an-drawer__stat-val">{person.views}</span>
                    <span className="an-drawer__stat-label">Views</span>
                  </div>
                  <div className="an-drawer__stat">
                    <span className="an-drawer__stat-val">{person.docs}</span>
                    <span className="an-drawer__stat-label">Docs</span>
                  </div>
                  <div className={`an-drawer__stat ${person.sensitive_views > 0 ? "an-drawer__stat--red" : ""}`}>
                    <span className="an-drawer__stat-val">{person.sensitive_views}</span>
                    <span className="an-drawer__stat-label">Sensitive</span>
                  </div>
                </div>

                {byModule.length > 0 && (
                  <div className="an-drawer__section">
                    <p className="an-drawer__section-title">Modules used</p>
                    <div className="an-drawer__bars">
                      {byModule.map(({ label, count, pct }) => (
                        <div key={label} className="an-drawer__bar-row">
                          <span className="an-drawer__bar-label">{label}</span>
                          <div className="an-drawer__bar-track">
                            <div className="an-drawer__bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="an-drawer__bar-count">{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="an-drawer__section">
                  <p className="an-drawer__section-title">Recent activity</p>
                  {personFeed.length === 0 ? (
                    <p className="an-drawer__empty">No activity in this period.</p>
                  ) : (
                    <ul className="an-feed-list">
                      {personFeed.slice(0, 40).map((item) => (
                        <FeedRow key={item.id} item={item} hidePerson />
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function Analytics() {
  const [range, setRange] = useState(7);
  const [moduleFilter, setModuleFilter] = useState("all");
  const [q, setQ] = useState("");
  const [feedFilter, setFeedFilter] = useState("all");
  const [person, setPerson] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getAnalyticsSummary(range);
      setData(res);
    } catch (e) {
      setError("Could not load analytics.");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => { load(); }, [load]);

  // Build module list for filter dropdown from the by_module data.
  const moduleOptions = useMemo(() => {
    if (!data) return [];
    return data.by_module.map((m) => ({ slug: m.slug, label: m.label }));
  }, [data]);

  // Apply module filter to events (client-side on the feed/people).
  const filteredFeed = useMemo(() => {
    if (!data) return [];
    let items = data.feed;
    if (moduleFilter !== "all") items = items.filter((i) => i.page.category === moduleFilter);
    if (feedFilter === "sensitive") items = items.filter((i) => i.page.sensitive);
    else if (feedFilter === "offhours") items = items.filter((i) => i.off_hours);
    return items.slice(0, 40);
  }, [data, moduleFilter, feedFilter]);

  const filteredTopDocs = useMemo(() => {
    if (!data) return [];
    if (moduleFilter === "all") return data.top_docs;
    return data.top_docs.filter((d) => d.category === moduleFilter);
  }, [data, moduleFilter]);

  const filteredModules = useMemo(() => {
    if (!data) return [];
    if (moduleFilter === "all") return data.by_module;
    return data.by_module.filter((m) => m.slug === moduleFilter);
  }, [data, moduleFilter]);

  const filteredPeople = useMemo(() => {
    if (!data) return [];
    const ql = q.toLowerCase();
    return data.people.filter(
      (p) =>
        !ql ||
        (p.name || "").toLowerCase().includes(ql) ||
        p.email.toLowerCase().includes(ql)
    );
  }, [data, q]);

  const filteredUntouched = useMemo(() => {
    if (!data) return [];
    if (moduleFilter === "all") return data.untouched;
    return data.untouched.filter((d) => d.category === moduleFilter);
  }, [data, moduleFilter]);

  const maxModuleViews = Math.max(1, ...(filteredModules.map((m) => m.views)));
  const maxPersonViews = Math.max(1, ...(filteredPeople.map((p) => p.views)));
  const selectedPerson = data?.people.find((p) => p.id === person) || null;

  if (loading && !data) {
    return (
      <div className="page">
        <div className="table__empty" style={{ padding: "80px 0" }}>Loading analytics…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <div className="table__empty" style={{ padding: "80px 0" }}>{error}</div>
      </div>
    );
  }

  return (
    <div className="page an-page">
      {/* Page header */}
      <div className="page-head">
        <div>
          <h2 className="page-head__title">Analytics</h2>
          <p className="page-head__sub">
            Who viewed what, when — across every module and document.
          </p>
        </div>
        <div className="an-controls">
          <select
            className="an-select"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
          >
            <option value="all">All modules</option>
            {moduleOptions.map((m) => (
              <option key={m.slug} value={m.slug}>{m.label}</option>
            ))}
          </select>
          <div className="an-range-btns">
            {RANGES.map((r) => (
              <button
                key={r.k}
                className={`an-range-btn ${range === r.k ? "an-range-btn--active" : ""}`}
                onClick={() => setRange(r.k)}
              >
                {r.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="an-kpi-grid">
        <KpiCard
          icon={<EyeIcon />}
          label="Document views"
          value={data.kpis.views}
          tone="blue"
        />
        <KpiCard
          icon={<UsersIcon />}
          label="Active team members"
          value={`${data.kpis.active_users}/${data.kpis.total_users}`}
          sub={`${Math.round((data.kpis.active_users / Math.max(1, data.kpis.total_users)) * 100)}% of team`}
          tone="teal"
        />
        <KpiCard
          icon={<DocIcon />}
          label="Documents opened"
          value={data.kpis.docs_opened}
          tone="slate"
        />
        <KpiCard
          icon={<LockIcon />}
          label="Sensitive views"
          value={data.kpis.sensitive_views}
          sub="Credentials & restricted docs"
          tone="red"
        />
        <KpiCard
          icon={<MoonIcon />}
          label="Off-hours views"
          value={data.kpis.off_hours_views}
          sub={`Before 7am or after 9pm (${TIMEZONE_LABEL})`}
          tone="amber"
        />
      </div>

      {/* Trend + Feed */}
      <div className="an-two-col an-two-col--3-1">
        <div className="an-panel">
          <SectionHead
            title="Views over time"
            sub={range === 1 ? `By hour (${TIMEZONE_LABEL})` : `Daily — last ${range} days`}
          />
          <div className="an-chart-area">
            <SparkArea data={data.trend} color="var(--blue-500)" />
          </div>
        </div>

        <div className="an-panel an-panel--feed">
          <div className="an-panel__head-row">
            <SectionHead title="Activity" sub="Opens and reads" />
            <span className="an-live-dot" />
          </div>
          <div className="an-feed-filters">
            {["all", "sensitive", "offhours"].map((f) => (
              <button
                key={f}
                className={`an-feed-filter ${feedFilter === f ? "an-feed-filter--active" : ""}`}
                onClick={() => setFeedFilter(f)}
              >
                {f === "all" ? "All" : f === "sensitive" ? "Sensitive" : "Off-hours"}
              </button>
            ))}
          </div>
          <ul className="an-feed-list">
            {filteredFeed.map((item) => (
              <FeedRow key={item.id} item={item} onPerson={setPerson} />
            ))}
            {filteredFeed.length === 0 && (
              <li className="an-feed-empty">No activity in this period.</li>
            )}
          </ul>
        </div>
      </div>

      {/* Top docs + Module bars */}
      <div className="an-two-col an-two-col--3-2">
        <div className="an-panel">
          <SectionHead title="Most visited documents" sub="Ranked by total opens" />
          <table className="an-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Document</th>
                <th>Module</th>
                <th className="an-table__r">Viewers</th>
                <th className="an-table__r">Views</th>
              </tr>
            </thead>
            <tbody>
              {filteredTopDocs.map((d, i) => (
                <tr key={d.id}>
                  <td className="an-table__rank">{i + 1}</td>
                  <td>
                    <span className="an-table__doc-name">
                      {d.sensitive && <LockIcon size={12} className="an-table__lock" />}
                      {d.title}
                    </span>
                  </td>
                  <td>
                    {d.module_label && (
                      <span className="an-tag an-tag--slate">{d.module_label}</span>
                    )}
                  </td>
                  <td className="an-table__r an-muted">{d.people}</td>
                  <td className="an-table__r an-bold">{d.views}</td>
                </tr>
              ))}
              {filteredTopDocs.length === 0 && (
                <tr>
                  <td colSpan={5} className="an-table__empty">No data for this period.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="an-panel">
          <SectionHead title="Views by module" sub="Which cards get the most attention" />
          <div className="an-mod-bars">
            {filteredModules.map((m, i) => {
              const barColors = [
                "var(--blue-500)",
                "var(--cyan-500)",
                "var(--success)",
                "var(--warn)",
                "var(--blue-700)",
                "var(--blue-400)",
              ];
              const fill = barColors[i % barColors.length];
              return (
                <div key={m.slug} className="an-mod-bar">
                  <span className="an-mod-bar__label">{m.label}</span>
                  <div className="an-mod-bar__track">
                    <div
                      className="an-mod-bar__fill"
                      style={{
                        width: `${(m.views / maxModuleViews) * 100}%`,
                        background: fill,
                      }}
                    />
                  </div>
                  <span className="an-mod-bar__count">{m.views}</span>
                </div>
              );
            })}
            {filteredModules.length === 0 && (
              <p className="an-empty-msg">No data for this period.</p>
            )}
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className="an-panel">
        <SectionHead title="When people read" sub={`Day × hour (${TIMEZONE_LABEL}) — darker = busier`} />
        <div className="an-heatmap-wrap">
          <div className="an-heatmap">
            {data.heat.data.map((row, d) => (
              <div key={d} className="an-heatmap__row">
                <span className="an-heatmap__day">{DAYS[d]}</span>
                {row.map((v, h) => {
                  const off = isOffHour(h);
                  const opacity = v === 0 ? 0.07 : 0.14 + (v / data.heat.max) * 0.86;
                  const bg = v === 0
                    ? "var(--slate-200)"
                    : off
                    ? "var(--warn)"
                    : "var(--blue-500)";
                  return (
                    <div
                      key={h}
                      className="an-heatmap__cell"
                      title={`${DAYS[d]} ${h}:00 — ${v} views`}
                      style={{ background: bg, opacity }}
                    />
                  );
                })}
              </div>
            ))}
            <div className="an-heatmap__row an-heatmap__row--hours">
              <span className="an-heatmap__day" />
              {Array.from({ length: 24 }, (_, h) => (
                <span key={h} className="an-heatmap__hour">
                  {h % 6 === 0 ? h : ""}
                </span>
              ))}
            </div>
          </div>
          <div className="an-heatmap__legend">
            <span className="an-heatmap__legend-item">
              <span className="an-heatmap__legend-dot" style={{ background: "var(--blue-500)" }} />
              Working hours
            </span>
            <span className="an-heatmap__legend-item">
              <span className="an-heatmap__legend-dot" style={{ background: "var(--warn)" }} />
              Off-hours
            </span>
          </div>
        </div>
      </div>

      {/* Team activity */}
      <div className="an-panel">
        <div className="an-panel__head-row">
          <SectionHead title="Team activity" sub="Click anyone to see exactly what they opened" />
          <label className="an-search">
            <SearchIcon />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or email…"
            />
          </label>
        </div>
        <div className="an-people-wrap">
          <table className="an-table an-people-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Views</th>
                <th>Docs</th>
                <th>Top module</th>
                <th>Sensitive</th>
                <th className="an-table__r">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {filteredPeople.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => setPerson(p.id)}
                  className="an-people-row"
                >
                  <td>
                    <div className="an-people-row__who">
                      <Avatar src={p.avatar_url} name={p.name} email={p.email} size={34} />
                      <span className="an-people-row__name">{p.name || p.email}</span>
                    </div>
                  </td>
                  <td>
                    <div className="an-people-row__bar-cell">
                      <div className="an-people-row__bar-track">
                        <div
                          className="an-people-row__bar-fill"
                          style={{ width: `${(p.views / maxPersonViews) * 100}%` }}
                        />
                      </div>
                      <span className="an-people-row__count">{p.views}</span>
                    </div>
                  </td>
                  <td className="an-muted">{p.docs}</td>
                  <td className="an-muted">{p.top_module || "—"}</td>
                  <td>
                    {p.sensitive_views > 0 ? (
                      <span className="an-tag an-tag--red">{p.sensitive_views}</span>
                    ) : (
                      <span className="an-muted">—</span>
                    )}
                  </td>
                  <td className="an-table__r">
                    {p.last_seen ? (
                      <span className="an-muted">{ago(p.last_seen)}</span>
                    ) : (
                      <span className="an-tag an-tag--slate">Inactive</span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredPeople.length === 0 && (
                <tr>
                  <td colSpan={6} className="an-table__empty">No results.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Untouched */}
      {filteredUntouched.length > 0 && (
        <div className="an-panel">
          <div className="an-panel__head-row">
            <SectionHead
              title="Documents nobody opened"
              sub={`${filteredUntouched.length} docs with zero views — outdated or hard to find?`}
            />
          </div>
          <div className="an-untouched">
            {filteredUntouched.map((d) => (
              <span key={d.id} className="an-untouched__tag">
                {d.title}
                {d.module_label && (
                  <span className="an-untouched__mod">· {d.module_label}</span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Person drawer */}
      <PersonDrawer
        personId={person}
        people={data.people}
        feed={data.feed}
        onClose={() => setPerson(null)}
      />
    </div>
  );
}

// ── Icons (inline SVG, consistent with app's existing icon style) ─────────────

function EyeIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function UsersIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DocIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="14 2 14 8 20 8" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="16" y1="13" x2="8" y2="13" strokeLinecap="round" />
      <line x1="16" y1="17" x2="8" y2="17" strokeLinecap="round" />
    </svg>
  );
}

function LockIcon({ size = 16, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MoonIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SearchIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="18" y1="6" x2="6" y2="18" strokeLinecap="round" />
      <line x1="6" y1="6" x2="18" y2="18" strokeLinecap="round" />
    </svg>
  );
}
