import { useEffect, useRef, useState } from "react";

import { getMigration, pauseMigration, reformatOne, resetMigration, startMigration, updateSessionCookie } from "../../api/migrations.js";
import Button from "../ui/Button.jsx";

const KIND = "papyrs_reformat";
const STATE_LABEL = {
  idle: "Not started", running: "Running", paused: "Paused, resumable",
  completed: "Completed", failed: "Failed", awaiting_cookie: "Session expired",
};

// Re-fix the formatting of already-migrated Papyrs docs, in place. Run a small
// batch to test (type a number), then "Run till the end". Live progress; on a
// Papyrs session expiry it pauses and asks for a fresh cookie.
export default function ReformatModal({ onClose }) {
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cookie, setCookie] = useState("");
  const [count, setCount] = useState(2);
  const [err, setErr] = useState("");
  const [oneRef, setOneRef] = useState("");
  const [oneBusy, setOneBusy] = useState(false);
  const [oneResult, setOneResult] = useState(null);
  const timer = useRef();

  async function refresh() {
    try { setJob(await getMigration(KIND)); } catch { /* keep last */ }
  }
  useEffect(() => {
    refresh();
    timer.current = setInterval(refresh, 2500); // live progress while open
    return () => clearInterval(timer.current);
  }, []);

  const normCookie = (c) => {
    c = (c || "").trim();
    if (!c) return "";
    return c.includes("=") ? c : `sessionid=${c}`;
  };

  // Start/resume a run of `limit` pages (null = to the end). Sets the cookie
  // first if one was pasted, so 360 embeds are pulled.
  async function run(limit) {
    setErr("");
    setBusy(true);
    try {
      const c = normCookie(cookie);
      if (c) await updateSessionCookie(KIND, c);
      setJob(await startMigration(KIND, limit));
    } catch (e) {
      setErr(e?.response?.data?.detail || "Could not start the run.");
    } finally {
      setBusy(false);
    }
  }

  // Reformat just one doc, to test/confirm a fix. Sets the cookie first if one
  // was pasted (needed for 360 embeds + re-hosting images/files).
  async function onReformatOne() {
    const ref = oneRef.trim();
    if (!ref) return;
    setOneBusy(true);
    setOneResult(null);
    try {
      const c = normCookie(cookie);
      if (c) await updateSessionCookie(KIND, c);
      setOneResult(await reformatOne(KIND, ref));
      refresh();
    } catch (e) {
      setOneResult({ status: "failed", message: e?.response?.data?.detail || "Could not reformat that doc." });
    } finally {
      setOneBusy(false);
    }
  }

  async function onPause() {
    setBusy(true);
    try { setJob(await pauseMigration(KIND)); } finally { setBusy(false); }
  }

  async function onReset() {
    if (!window.confirm("Reset progress to 0? This clears the counters so you can re-run from scratch. (Page content is not changed.)")) return;
    setBusy(true);
    try { setJob(await resetMigration(KIND)); } finally { setBusy(false); }
  }

  // Mid-run cookie refresh — resumes the waiting runner right where it stopped.
  async function onSubmitCookie() {
    const c = normCookie(cookie);
    if (!c) return;
    setBusy(true);
    try {
      await updateSessionCookie(KIND, c);
      setCookie("");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const running = job?.state === "running";
  const awaiting = job?.state === "awaiting_cookie";
  const total = job?.total || 0;
  const processed = job?.processed || 0;
  const remaining = Math.max(0, total - processed);
  const pct = total ? Math.round((processed / total) * 100) : 0;
  const completed = job?.state === "completed" || (total > 0 && remaining === 0 && !running);
  const n = Math.max(1, Math.min(Number(count) || 1, remaining || 9999));

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onClose}>×</button>
        <p className="eyebrow modal__kicker">Papyrs · re-format existing docs</p>
        <h3 className="modal__title">Fix formatting from Papyrs</h3>
        <p className="modal__sub">
          Rebuilds already-migrated pages with correct line breaks, horizontal image
          galleries, and embedded 360 tours — <strong>in place</strong>, never deleting.
          Test on a few first, then run the rest. Pages that don't verify 100% are
          skipped and listed for manual review.
        </p>

        {job && (
          <>
            <div className="mig-statusrow">
              <span className={`mig-badge mig-badge--${job.state}`}>{STATE_LABEL[job.state] || job.state}</span>
              <span className="mig-count">{processed}/{total || "?"} · {remaining} left</span>
            </div>
            <div className="mig-bar"><div className="mig-bar__fill" style={{ width: `${pct}%` }} /></div>

            <div className="mig-grid">
              <Stat label="Reformatted" value={job.updated} />
              <Stat label="Skipped" value={job.skipped} />
              <Stat label="Failed" value={job.failed} />
              <Stat label="Left" value={remaining} />
            </div>

            {job.message && !awaiting && <p className="login__error">{job.message}</p>}

            {/* Session cookie — needed to embed 360 tours; also the refresh path. */}
            <div className={`mig-cookie ${awaiting ? "mig-cookie--alert" : ""}`}>
              <p className="mig-cookie__title">
                {awaiting ? "Papyrs session expired" : "Papyrs session cookie (for 360 embeds)"}
              </p>
              <p className="mig-cookie__hint">
                Paste a fresh <code>sessionid</code> (DevTools → Application → Cookies →
                fresh-rooms-lh.papyrs.com). {awaiting ? "It'll pick up right where it stopped." : "Optional, but 360 tours need it."}
              </p>
              <div className="mig-cookie__row">
                <input
                  className="field__input"
                  placeholder="sessionid=…"
                  value={cookie}
                  onChange={(e) => setCookie(e.target.value)}
                />
                {awaiting && <Button onClick={onSubmitCookie} loading={busy}>Update &amp; continue</Button>}
              </div>
            </div>

            {(job.errors?.length > 0) && (
              <details className="mig-details">
                <summary>{job.errors.length} page(s) need manual review</summary>
                <ul>
                  {job.errors.slice(0, 30).map((e, i) => (
                    <li key={i}><strong>#{e.page_id} {e.title}</strong> — {e.error}</li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}

        {/* Reformat a single doc — paste its Papyrs link to test/confirm a fix. */}
        <div className="mig-one">
          <p className="mig-one__title">Reformat one document</p>
          <p className="mig-one__hint">
            Paste a <strong>Papyrs page link</strong> (or a KB doc link / number) to re-pull just
            that page — handy to confirm a fix on a single doc.
          </p>
          <div className="mig-one__row">
            <input
              className="field__input"
              placeholder="https://fresh-rooms-lh.papyrs.com/…  or  18"
              value={oneRef}
              onChange={(e) => setOneRef(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onReformatOne()}
            />
            <Button variant="ghost" onClick={onReformatOne} loading={oneBusy} disabled={!oneRef.trim()}>
              Reformat
            </Button>
          </div>
          {oneResult && <OneResult r={oneResult} />}
        </div>

        {err && <p className="login__error">{err}</p>}

        {!awaiting && (
          <div className="modal__actions modal__actions--reformat">
            <div className="reformat-left">
              {!running && (processed > 0 || completed || (job?.errors?.length || 0) > 0) && (
                <Button variant="ghost" onClick={onReset} loading={busy}>Reset</Button>
              )}
            </div>
            <div className="reformat-right">
              {running ? (
                <Button variant="ghost" onClick={onPause} loading={busy}>Pause</Button>
              ) : completed ? (
                <span className="mig-done">✔ All done</span>
              ) : (
                <div className="reformat-run">
                  <label className="reformat-run__num">
                    <span>Run</span>
                    <input
                      type="number" min="1" max={remaining || 999}
                      value={count}
                      onChange={(e) => setCount(e.target.value)}
                    />
                    <span>doc{n === 1 ? "" : "s"}</span>
                  </label>
                  <Button variant="ghost" onClick={() => run(n)} loading={busy}>Run {n}</Button>
                  <Button onClick={() => run(null)} loading={busy}>Run till the end</Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// One line per media type: "Images 3/3", "Tours 4 · 2 unreadable", etc.
function ReportRow({ label, stat }) {
  if (!stat || !stat.total) return null;
  const placed = stat.placed ?? 0;
  const bad = (stat.missing || 0) + (stat.unreadable || 0);
  return (
    <span className={`mig-one__chip ${bad ? "mig-one__chip--bad" : "mig-one__chip--ok"}`}>
      {label} {placed}/{stat.total}
      {stat.missing ? ` · ${stat.missing} missing` : ""}
      {stat.unreadable ? ` · ${stat.unreadable} unreadable` : ""}
    </span>
  );
}

// Outcome of a single-doc reformat, with a per-media-type breakdown so nothing
// is dropped without being reported.
function OneResult({ r }) {
  const tone =
    r.status === "updated" ? (r.gaps?.length ? "warn" : "ok") :
    r.status === "skipped" ? "warn" : "bad";
  const head =
    r.status === "updated" ? (r.gaps?.length ? "⚠ Reformatted with gaps" : "✔ Reformatted") :
    r.status === "skipped" ? "Skipped — left untouched" :
    r.status === "awaiting_cookie" ? "Session expired" :
    "Couldn't reformat";
  const detail =
    r.status === "updated"
      ? (r.gaps?.length ? `Applied, but: ${r.gaps.join("; ")}.` : "Applied cleanly — open it to check.")
      : (r.error || r.message || "");
  const rep = r.report;
  return (
    <div className={`mig-one__result mig-one__result--${tone}`}>
      <div className="mig-one__result-head">
        {head}
        {r.title ? <> · <strong>{r.title}</strong></> : null}
      </div>
      {detail && <div className="mig-one__result-detail">{detail}</div>}
      {rep && (
        <div className="mig-one__report">
          <ReportRow label="Images" stat={rep.images} />
          <ReportRow label="Tours/embeds" stat={rep.embeds} />
          <ReportRow label="Videos" stat={rep.videos} />
          <ReportRow label="Files" stat={rep.files} />
        </div>
      )}
      {r.page_id && (
        <a className="mig-one__result-link" href={`/knowledge/${r.page_id}`} target="_blank" rel="noopener">
          Open doc #{r.page_id} ↗
        </a>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="mig-stat">
      <span className="mig-stat__value">{value ?? 0}</span>
      <span className="mig-stat__label">{label}</span>
    </div>
  );
}
