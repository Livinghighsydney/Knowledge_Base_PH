import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

import { useAuth } from "../context/AuthContext.jsx";
import Button from "../components/ui/Button.jsx";
import TextField from "../components/ui/TextField.jsx";
import PasswordField from "../components/ui/PasswordField.jsx";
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

export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      const status = err?.response?.status;
      setError(status === 401 ? "Incorrect email or password." : "Something went wrong. Try again.");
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
            Internal Operations
          </motion.p>
          <motion.h2 className="login__title" variants={rise} custom={1}>
            Welcome back
          </motion.h2>
          <motion.p className="login__subtitle" variants={rise} custom={2}>
            Sign in to the Living High knowledge platform.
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
            <motion.div variants={rise} custom={4}>
              <PasswordField
                id="password"
                label="Password"
                autoComplete="current-password"
                placeholder="••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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

            <motion.div variants={rise} custom={5}>
              <Button type="submit" loading={loading} className="login__submit">
                Sign in
              </Button>
            </motion.div>

            <motion.p className="login__forgot" variants={rise} custom={6}>
              <Link to="/forgot-password" className="login__link">Forgot your password?</Link>
            </motion.p>
          </form>

          <motion.p className="login__foot" variants={rise} custom={7}>
            Access is invitation-only. Contact an administrator for an account.
          </motion.p>
        </motion.div>
      </section>
    </div>
  );
}
