import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { googleAuthUrl, googleCommit, googleDocs, googlePreview } from "../../api/imports.js";
import { clearGoogleToken, getGoogleToken, setGoogleToken } from "../../api/googleSession.js";
import { useAuth } from "../../context/AuthContext.jsx";
import Button from "../ui/Button.jsx";
import PageMetaFields from "./PageMetaFields.jsx";

const isAdmin = (role) => role === "admin" || role === "super_admin";
const blank = { type: "building", title: "", address: "", suburb: "", bedrooms: null, bathrooms: null, department: null };

// A Google 401 (expired/revoked token) surfaces as a 502 with "401" in the detail.
const isGoogleAuthError = (err) => {
  const s = err?.response?.status;
  const d = err?.response?.data?.detail || "";
  return s === 401 || (s === 502 && /401|invalid_grant|unauthor|expired/i.test(d));
};

export default function ImportModal({ onClose }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const stored = getGoogleToken();
  const [step, setStep] = useState(stored ? "select" : "connect"); // connect | select | classify
  const [token, setToken] = useState(stored || "");
  const [docs, setDocs] = useState([]);
  const [doc, setDoc] = useState(null);
  const [preview, setPreview] = useState(null);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // Reuse an existing session connection: load docs straight away.
  useEffect(() => {
    if (stored) loadDocs(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function expired() {
    clearGoogleToken();
    setToken("");
    setStep("connect");
    setError("Your Google session expired — please reconnect.");
  }

  async function loadDocs(t) {
    setBusy(true);
    try {
      setDocs(await googleDocs(t));
      setStep("select");
    } catch (err) {
      if (isGoogleAuthError(err)) return expired();
      setError("Couldn't load your Google Docs.");
    } finally {
      setBusy(false);
    }
  }

  async function onToken(t) {
    if (!t) return setError("Google sign-in failed or was cancelled.");
    setGoogleToken(t);
    setToken(t);
    await loadDocs(t);
  }

  async function connect() {
    setError("");
    let url;
    try {
      url = await googleAuthUrl();
    } catch (err) {
      return setError(err?.response?.status === 503
        ? "Google import isn't configured on the server yet."
        : "Couldn't start Google sign-in.");
    }

    // The popup writes the token to localStorage (same origin); poll for it —
    // bulletproof vs. opener/COOP and storage-event timing.
    try { localStorage.removeItem("lh_google_auth"); } catch {}
    const popup = window.open(url, "google-auth", "width=520,height=660");
    const started = Date.now();

    const poll = setInterval(() => {
      let raw = null;
      try { raw = localStorage.getItem("lh_google_auth"); } catch {}
      if (raw) {
        clearInterval(poll);
        try { localStorage.removeItem("lh_google_auth"); } catch {}
        let t = "";
        try { t = JSON.parse(raw).token; } catch {}
        onToken(t);
        return;
      }
      let closed = false;
      try { closed = popup && popup.closed; } catch { closed = false; } // COOP may block .closed
      if (closed || Date.now() - started > 180000) {
        clearInterval(poll);
      }
    }, 400);
  }

  async function choose(d) {
    setDoc(d);
    setError("");
    setBusy(true);
    try {
      const p = await googlePreview(token, d.id);
      setPreview(p);
      setForm({ ...blank, title: p.title });
      setStep("classify");
    } catch (err) {
      if (isGoogleAuthError(err)) return expired();
      setError("Couldn't open that document.");
    } finally {
      setBusy(false);
    }
  }

  async function doImport() {
    setError("");
    if (!form.title.trim()) return setError("Title is required.");
    if (form.type === "building" && !form.address?.trim()) return setError("Building pages need an address.");
    if (form.type === "department" && !form.department) return setError("Department pages need a department.");
    setBusy(true);
    try {
      const page = await googleCommit({ access_token: token, file_id: doc.id, ...form });
      navigate(`/knowledge/${page.id}`);
    } catch (err) {
      if (isGoogleAuthError(err)) return expired();
      setError(err?.response?.data?.detail || "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onClose}>×</button>
        <p className="eyebrow modal__kicker">Google import · one-time</p>
        <h3 className="modal__title">Import from Google Docs</h3>

        {step === "connect" && (
          <>
            <p className="modal__sub">Connect Google, pick a doc, and it becomes a page here. The Google copy is retired after import.</p>
            <div className="modal__actions modal__actions--end">
              <Button onClick={connect} loading={busy}>Connect Google</Button>
            </div>
          </>
        )}

        {step === "select" && (
          <>
            <p className="imp-connected">
              <span className="imp-connected__dot" /> Connected to Google · pick a document
            </p>
            <div className="imp-docs">
              {busy ? (
                <p className="modal__sub">Loading your Google Docs…</p>
              ) : docs.length === 0 ? (
                <p className="modal__sub">No Google Docs found in this account.</p>
              ) : (
                docs.map((d) => (
                  <button key={d.id} className="imp-doc" onClick={() => choose(d)} disabled={busy}>
                    <span>{d.name}</span>
                    <span className="imp-doc__arrow">→</span>
                  </button>
                ))
              )}
            </div>
          </>
        )}

        {step === "classify" && (
          <>
            {preview?.already_imported && (
              <p className="pe-readonly">This document was already imported — importing again will create a duplicate.</p>
            )}
            <label className="field">
              <span className="field__label">Page type</span>
              <select className="field__input" value={form.type} onChange={(e) => setField("type", e.target.value)}>
                <option value="building">Building</option>
                <option value="department">Department</option>
                {isAdmin(user?.role) && <option value="general">General</option>}
              </select>
            </label>
            <div style={{ marginTop: 14 }}>
              <PageMetaFields form={form} setField={setField} editable />
            </div>
            {error && <p className="login__error">{error}</p>}
            <div className="modal__actions modal__actions--end">
              <Button variant="ghost" onClick={() => setStep("select")}>Back</Button>
              <Button onClick={doImport} loading={busy}>Import page</Button>
            </div>
          </>
        )}

        {error && step !== "classify" && <p className="login__error">{error}</p>}
      </div>
    </div>
  );
}
