import { useEffect, useRef, useState } from "react";

import { getMigration, pauseMigration, startMigration, updateSessionCookie } from "../../api/migrations.js";
import Button from "../ui/Button.jsx";

const KIND = "papyrs_handbooks";
const STATE_LABEL = {
  idle: "Not started", running: "Running", paused: "Paused",
  completed: "Completed", failed: "Failed", awaiting_cookie: "Session expired",
};

export default function MigrationModal({ onClose }) {
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cookie, setCookie] = useState("");
  const timer = useRef();

  async function refresh() {
    try { setJob(await getMigration(KIND)); } catch { /* keep last */ }
  }

  useEffect(() => {
    refresh();
    timer.current = setInterval(refresh, 3000); // live progress while open
    return () => clearInterval(timer.current);
  }, []);

  async function onStart() {
    setBusy(true);
    try { setJob(await startMigration(KIND)); } finally { setBusy(false); }
  }
  async function onPause() {
    setBusy(true);
    try { setJob(await pauseMigration(KIND)); } finally { setBusy(false); }
  }

  async function onSubmitCookie() {
    let c = cookie.trim();
    if (!c) return;
    if (!c.includes("=")) c = `sessionid=${c}`; // accept just the value
    setBusy(true);
    try {
      await updateSessionCookie(KIND, c);
      await startMigration(KIND); // ensure the runner is alive + resumed
      setCookie("");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const running = job?.state === "running";
  const awaiting = job?.state === "awaiting_cookie";
  const pct = job?.total ? Math.round((job.processed / job.total) * 100) : 0;
  const startLabel = (job?.processed || 0) > 0 && job?.state !== "completed" ? "Resume" : "Start migration";

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onClose}>×</button>
        <p className="eyebrow modal__kicker">Papyrs · one-time migration</p>
        <h3 className="modal__title">Property Handbooks → Knowledge Base</h3>
        <p className="modal__sub">
          Imports the 209 property handbooks as <strong>draft</strong> building pages
          (never sent to the chatbot until you publish). Runs in the background and
          resumes where it left off.
        </p>

        {job && (
          <>
            <div className="mig-statusrow">
              <span className={`mig-badge mig-badge--${job.state}`}>{STATE_LABEL[job.state] || job.state}</span>
              <span className="mig-count">{job.processed}/{job.total || "?"}</span>
            </div>
            <div className="mig-bar"><div className="mig-bar__fill" style={{ width: `${pct}%` }} /></div>

            <div className="mig-grid">
              <Stat label="Created" value={job.created} />
              <Stat label="Skipped" value={job.skipped} />
              <Stat label="Failed" value={job.failed} />
              <Stat label="Duplicates" value={job.duplicates?.length || 0} />
              <Stat label="Images pending" value={job.pending_media?.length || 0} />
            </div>

            {job.message && !awaiting && <p className="login__error">{job.message}</p>}

            {awaiting && (
              <div className="mig-cookie">
                <p className="mig-cookie__title">Papyrs session expired</p>
                <p className="mig-cookie__hint">
                  Paste a fresh <code>sessionid</code> (DevTools → Application → Cookies →
                  fresh-rooms-lh.papyrs.com) and it'll pick up right where it left off.
                </p>
                <div className="mig-cookie__row">
                  <input
                    className="field__input"
                    placeholder="sessionid=…"
                    value={cookie}
                    onChange={(e) => setCookie(e.target.value)}
                  />
                  <Button onClick={onSubmitCookie} loading={busy}>Update & resume</Button>
                </div>
              </div>
            )}

            {job.duplicates?.length > 0 && (
              <details className="mig-details">
                <summary>{job.duplicates.length} duplicate title(s) flagged</summary>
                <ul>{job.duplicates.map((d, i) => <li key={i}>{d.title} ({d.page_ids.length}×)</li>)}</ul>
              </details>
            )}
          </>
        )}

        {!awaiting && (
          <div className="modal__actions modal__actions--end">
            {running ? (
              <Button variant="ghost" onClick={onPause} loading={busy}>Pause</Button>
            ) : (
              <Button onClick={onStart} loading={busy}>{startLabel}</Button>
            )}
          </div>
        )}
      </div>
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
