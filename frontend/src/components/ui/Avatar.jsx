import { useState } from "react";

// Renders a user's profile picture, falling back to initials when there's no
// image (or it fails to load). Used everywhere a user is shown.
export default function Avatar({ src, name, email, size = 38, className = "" }) {
  const [broken, setBroken] = useState(false);
  const label = initials(name, email);
  const showImg = src && !broken;

  return (
    <span
      className={`avatar ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      title={name || email || undefined}
    >
      {showImg ? (
        <img
          className="avatar__img"
          src={src}
          alt={name || email || "avatar"}
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="avatar__initials">{label}</span>
      )}
    </span>
  );
}

function initials(name, email) {
  const source = (name || "").trim();
  if (source) {
    const parts = source.split(/\s+/);
    const chars = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2);
    return chars.toUpperCase();
  }
  return (email || "··").slice(0, 2).toUpperCase();
}
