import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";

import { inviteUser } from "../../api/users.js";
import { TEAMS } from "../../constants/departments.js";
import Button from "../ui/Button.jsx";
import TextField from "../ui/TextField.jsx";
import { EMAIL_DOMAIN } from "../../constants/region.js";

const ROLES = [
  { value: "staff", label: "Staff — add/edit knowledge base only" },
  { value: "gm", label: "GM — every module except team & audit" },
  { value: "admin", label: "Admin — full access" },
];

export default function InviteModal({ onClose, onInvited }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("staff");
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [invited, setInvited] = useState(null);
  const [copied, setCopied] = useState(false);

  const toggleTeam = (t) =>
    setTeams((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  // Team scoping only matters for Staff — GMs/Admins already see the whole KB.
  const showTeams = role === "staff";

  const inviteLink = invited
    ? `${window.location.origin}/accept-invite?token=${invited.invite_token}`
    : "";

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await inviteUser(email.trim(), role, showTeams ? teams : []);
      setInvited(res);
      onInvited?.();
    } catch (err) {
      const status = err?.response?.status;
      setError(status === 409 ? "That email already has an account." : "Could not send the invite.");
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return createPortal(
    <div className="drawer-overlay" onMouseDown={onClose}>
      <motion.aside
        className="drawer"
        onMouseDown={(e) => e.stopPropagation()}
        initial={{ x: "-100%" }}
        animate={{ x: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
      >
        <button className="modal__close" onClick={onClose} aria-label="Close">×</button>

        <div className="drawer__body">
          {!invited ? (
            <>
              <p className="eyebrow modal__kicker">Invitation</p>
              <h3 className="modal__title">Invite a team member</h3>
              <p className="modal__sub">They'll receive a link to set their password and join.</p>

              <form onSubmit={submit} className="modal__form">
                <TextField
                  id="invite-email"
                  label="Email address"
                  type="email"
                  placeholder={`name@${EMAIL_DOMAIN}`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <label className="field">
                  <span className="field__label">Role</span>
                  <select
                    className="field__input"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </label>

                {showTeams ? (
                  <div className="field">
                    <span className="field__label">
                      Teams
                      <span className="field__hint"> — which teams' docs they can access</span>
                    </span>
                    <div className="team-picker">
                      {TEAMS.map((t) => (
                        <label key={t.value} className={`team-chip ${teams.includes(t.value) ? "team-chip--on" : ""}`}>
                          <input
                            type="checkbox"
                            checked={teams.includes(t.value)}
                            onChange={() => toggleTeam(t.value)}
                          />
                          {t.label}
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="modal__note">Admins & GMs can see the entire knowledge base — no team selection needed.</p>
                )}

                {error && <p className="login__error">{error}</p>}

                <div className="modal__actions">
                  <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
                  <Button type="submit" loading={loading}>Send invite</Button>
                </div>
              </form>
            </>
          ) : (
            <>
              <p className="eyebrow modal__kicker modal__kicker--ok">Invite created</p>
              <h3 className="modal__title">
                {invited.email_sent ? "Invitation emailed" : "Share this link"}
              </h3>
              <p className="modal__sub">
                {invited.email_sent ? (
                  <>An email with the setup link was sent to <strong>{invited.email}</strong>.</>
                ) : (
                  <>Email isn't configured, so copy this link and send it to <strong>{invited.email}</strong>.</>
                )}
              </p>
              <div className="invite-link">
                <span className="invite-link__text">{inviteLink}</span>
                <button className="invite-link__copy" onClick={copy}>
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="modal__actions modal__actions--end">
                <Button onClick={onClose}>Done</Button>
              </div>
            </>
          )}
        </div>
      </motion.aside>
    </div>,
    document.body
  );
}
