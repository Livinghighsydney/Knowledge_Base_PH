import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";

import { useAuth } from "../context/AuthContext.jsx";
import Button from "../components/ui/Button.jsx";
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

export default function ResetPassword() {
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!token) return setError("This reset link is missing its token.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords don't match.");
    setLoading(true);
    try {
      await resetPassword(token, password);
      navigate("/", { replace: true }); // signed in with the fresh session
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(detail || "This reset link is invalid or has expired.");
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
            Password reset
          </motion.p>
          <motion.h2 className="login__title" variants={rise} custom={1}>
            Choose a new password
          </motion.h2>
          <motion.p className="login__subtitle" variants={rise} custom={2}>
            Pick a strong password. You'll be signed in as soon as it's set.
          </motion.p>

          <form onSubmit={onSubmit} className="login__form" noValidate>
            <motion.div variants={rise} custom={3}>
              <PasswordField
                id="password" label="New password" autoComplete="new-password"
                placeholder="At least 8 characters" value={password}
                onChange={(e) => setPassword(e.target.value)} required
              />
            </motion.div>
            <motion.div variants={rise} custom={4}>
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
            <motion.div variants={rise} custom={5}>
              <Button type="submit" loading={loading} className="login__submit">Set new password</Button>
            </motion.div>
          </form>

          <motion.p className="login__foot" variants={rise} custom={6}>
            <Link to="/login" className="login__link">← Back to sign in</Link>
          </motion.p>
        </motion.div>
      </section>
    </div>
  );
}
