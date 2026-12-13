import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";

import { useAuth } from "../context/AuthContext.jsx";
import Button from "../components/ui/Button.jsx";
import TextField from "../components/ui/TextField.jsx";
import PasswordField from "../components/ui/PasswordField.jsx";
import BrandPanel from "../components/login/BrandPanel.jsx";

const rise = {
  hidden: { opacity: 0, y: 16, filter: "blur(4px)" },
  show: (i) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { delay: 0.15 + i * 0.09, duration: 0.6, ease: [0.22, 1, 0.36, 1] },
  }),
};

export default function AcceptInvite() {
  const { acceptInvite } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!token) return setError("This invitation link is missing its token.");
    if (!firstName.trim()) return setError("Please enter your first name.");
    if (!lastName.trim()) return setError("Please enter your last name.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords don't match.");
    setLoading(true);
    try {
      await acceptInvite(token, firstName.trim(), lastName.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(detail || "This invitation is invalid or has expired.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login">
      <BrandPanel />
      <section className="login__form-side">
        <motion.div className="login__form-wrap" initial="hidden" animate="show">
          <motion.p className="eyebrow login__kicker" variants={rise} custom={0}>
            Accept invitation
          </motion.p>
          <motion.h2 className="login__title" variants={rise} custom={1}>
            Set your password
          </motion.h2>
          <motion.p className="login__subtitle" variants={rise} custom={2}>
            Tell us your name and choose a password to activate your Living High account.
          </motion.p>

          <form onSubmit={onSubmit} className="login__form" noValidate>
            <motion.div className="login__row" variants={rise} custom={3}>
              <TextField
                id="firstName" label="First name" type="text" autoComplete="given-name"
                placeholder="Jane" value={firstName}
                onChange={(e) => setFirstName(e.target.value)} required
              />
              <TextField
                id="lastName" label="Last name" type="text" autoComplete="family-name"
                placeholder="Doe" value={lastName}
                onChange={(e) => setLastName(e.target.value)} required
              />
            </motion.div>
            <motion.div variants={rise} custom={4}>
              <PasswordField
                id="password" label="New password" autoComplete="new-password"
                placeholder="At least 8 characters" value={password}
                onChange={(e) => setPassword(e.target.value)} required
              />
            </motion.div>
            <motion.div variants={rise} custom={5}>
              <PasswordField
                id="confirm" label="Confirm password" autoComplete="new-password"
                placeholder="Re-enter your password" value={confirm}
                onChange={(e) => setConfirm(e.target.value)} required
              />
            </motion.div>
            {error && (
              <motion.p
                className="login__error"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {error}
              </motion.p>
            )}
            <motion.div variants={rise} custom={6}>
              <Button type="submit" loading={loading} className="login__submit">Activate account</Button>
            </motion.div>
          </form>
        </motion.div>
      </section>
    </div>
  );
}
