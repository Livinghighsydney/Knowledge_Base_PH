import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";

import Button from "../ui/Button.jsx";

export default function ResendResultModal({ result, onClose }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/accept-invite?token=${result.invite_token}`;

  async function copy() {
    await navigator.clipboard.writeText(link);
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
          <p className="eyebrow modal__kicker modal__kicker--ok">Invite resent</p>
          <h3 className="modal__title">
            {result.email_sent ? "Invitation emailed" : "Share this link"}
          </h3>
          <p className="modal__sub">
            {result.email_sent ? (
              <>A fresh invite email was sent to <strong>{result.email}</strong>.</>
            ) : (
              <>Email isn't configured — copy this link and send it to <strong>{result.email}</strong>.</>
            )}
          </p>
          <div className="invite-link">
            <span className="invite-link__text">{link}</span>
            <button className="invite-link__copy" onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="modal__actions modal__actions--end">
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </motion.aside>
    </div>,
    document.body
  );
}
