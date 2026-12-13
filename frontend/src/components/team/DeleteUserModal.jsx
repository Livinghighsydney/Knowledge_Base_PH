import { useState } from "react";
import { createPortal } from "react-dom";

import { deleteUser } from "../../api/users.js";
import Button from "../ui/Button.jsx";

// Admin permanently deletes a user. Double confirmation: an explicit warning
// plus typing the member's email exactly before the delete button unlocks.
export default function DeleteUserModal({ user, onClose, onDeleted }) {
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const matches = confirmText.trim().toLowerCase() === user.email.toLowerCase();

  async function remove() {
    if (!matches) return;
    setDeleting(true);
    setError("");
    try {
      await deleteUser(user.id);
      onDeleted?.(user.id);
      onClose();
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(detail || "Could not delete this user.");
      setDeleting(false);
    }
  }

  return createPortal(
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal modal--danger" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onClose} aria-label="Close">×</button>
        <p className="eyebrow modal__kicker modal__kicker--danger">Permanently delete</p>
        <h3 className="modal__title">Delete {user.email}?</h3>

        <div className="danger-note">
          <strong>This cannot be undone.</strong> The account, its password, and
          its active sessions will be permanently removed and the member will
          immediately lose all access to the platform. Their past activity stays
          in the audit log.
        </div>

        <label className="modal__field">
          <span className="modal__label">
            Type <strong>{user.email}</strong> to confirm
          </span>
          <input
            className="modal__input"
            type="text"
            autoComplete="off"
            autoFocus
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={user.email}
          />
        </label>

        {error && <p className="login__error">{error}</p>}

        <div className="modal__actions modal__actions--end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            onClick={remove}
            loading={deleting}
            disabled={!matches}
          >
            Permanently delete
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
