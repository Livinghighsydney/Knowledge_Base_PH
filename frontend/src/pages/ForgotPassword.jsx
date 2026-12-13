import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";

import { forgotPassword } from "../api/auth.js";
import Button from "../components/ui/Button.jsx";
import TextField from "../components/ui/TextField.jsx";
import BrandPanel from "../components/login/BrandPanel.jsx";
import { EMAIL_DOMAIN } from "../constants/region.js";

const rise = {
  hidden: { opacity: 0, y: 16, filter: "blur(4px)" },
  show: (i) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { delay: 0.15 + i * 0.09, duration: 0.6, ease: [0.22, 1, 0.36, 1] },
  }),
};

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError("Please enter your email address.");
    setLoading(true);
    try {
      await forgotPassword(email.trim());
      setSent(true); // always — the server never reveals whether the account exists
    } catch {
      setError("Something went wrong. Please try again in a moment.");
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
            Password help
          </motion.p>
          <motion.h2 className="login__title" variants={rise} custom={1}>
            {sent ? "Check your email" : "Forgot your password?"}
          </motion.h2>

          {sent ? (
            <>
              <motion.p className="login__subtitle" variants={rise} custom={2}>
                If an account exists for <strong>{email.trim()}</strong>, we've sent a
                link to reset your password. It expires in a couple of hours — check
                your spam folder if you don't see it.
              </motion.p>
              <motion.p className="login__foot" variants={rise} custom={3}>
                <Link to="/login" className="login__link">← Back to sign in</Link>
              </motion.p>
            </>
          ) : (
            <>
              <motion.p className="login__subtitle" variants={rise} custom={2}>
                Enter your account email and we'll send you a link to set a new password.
              </motion.p>
              <form onSubmit={onSubmit} className="login__form" noValidate>
                <motion.div variants={rise} custom={3}>
                  <TextField
                    id="email"
                    label="Email address"
                    type="email"
                    autoComplete="email"
                    placeholder={`you@${EMAIL_DOMAIN}`}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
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
                <motion.div variants={rise} custom={4}>
                  <Button type="submit" loading={loading} className="login__submit">
                    Send reset link
                  </Button>
                </motion.div>
              </form>
              <motion.p className="login__foot" variants={rise} custom={5}>
                <Link to="/login" className="login__link">← Back to sign in</Link>
              </motion.p>
            </>
          )}
        </motion.div>
      </section>
    </div>
  );
}
