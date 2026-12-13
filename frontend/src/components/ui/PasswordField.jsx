import { useState } from "react";

// A password input with a show/hide toggle. The `type` is driven by the toggle,
// so any incoming `type` prop is ignored.
export default function PasswordField({ label, hint, id, type: _type, ...props }) {
  const [show, setShow] = useState(false);

  return (
    <label className="field" htmlFor={id}>
      <span className="field__label">{label}</span>
      <span className="field__wrap">
        <input
          id={id}
          className="field__input field__input--pw"
          type={show ? "text" : "password"}
          {...props}
        />
        <button
          type="button"
          className="field__eye"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          tabIndex={-1}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </span>
      {hint && <span className="field__hint">{hint}</span>}
    </label>
  );
}

function Eye() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOff() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 3l18 18" strokeLinecap="round" />
      <path d="M10.6 10.6a3 3 0 0 0 4.2 4.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.9 5.2A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.2 6.2A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 3.6-.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
