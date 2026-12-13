import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

import { useAuth } from "../../context/AuthContext.jsx";
import Avatar from "../ui/Avatar.jsx";
import RoleBadge from "../ui/RoleBadge.jsx";
import HelpButton from "../../onboarding/HelpButton.jsx";
import RegionBadge from "../ui/RegionBadge.jsx";
import BrandMark from "../ui/BrandMark.jsx";

const isManager = (role) => role === "gm" || role === "admin" || role === "super_admin";
const isAdmin = (role) => role === "admin" || role === "super_admin";

const TITLES = {
  "/team": "Team",
  "/knowledge": "Knowledge Base",
  "/audit": "Audit Log",
  "/analytics": "Analytics",
  "/settings": "Settings",
};

function titleFor(pathname) {
  if (pathname.startsWith("/knowledge")) return "Knowledge Base";
  return TITLES[pathname] || "Workspace";
}

export default function Topbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const profileRef = useRef(null);
  const canGoBack = pathname !== "/knowledge";

  // Close the profile popover on outside click / Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const go = (to) => {
    setMenuOpen(false);
    navigate(to);
  };

  const displayName = user?.display_name || user?.full_name || user?.email;

  return (
    <header className="topbar">
      <div className="topbar__lead">
        <button
          className="topbar__brand"
          onClick={() => navigate("/knowledge")}
          title="Home"
          aria-label="Home"
        >
          <span className="topbar__badge"><BrandMark size={22} /></span>
        </button>
        {canGoBack && (
          <button className="topbar__back" onClick={() => navigate(-1)} title="Go back" aria-label="Go back">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <div>
          <p className="topbar__eyebrow eyebrow">Living High Operations</p>
          <div className="title-with-region">
            <h1 className="topbar__title">{titleFor(pathname)}</h1>
            <RegionBadge size="sm" />
          </div>
        </div>
      </div>

      <div className="topbar__trail">
        <HelpButton />

        <div className="topbar__profile" ref={profileRef} data-tour="profile">
          <button
            className="topbar__user"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <Avatar src={user?.avatar_url} name={displayName} email={user?.email} size={34} />
            <span className="topbar__meta">
              <span className="topbar__email">{displayName}</span>
              <RoleBadge role={user?.role} />
            </span>
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                className="topbar__menu-pop"
                role="menu"
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {isAdmin(user?.role) && (
                  <button className="topbar__menu-item" onClick={() => go("/team")}>
                    <TeamIcon /> <span>Team</span>
                  </button>
                )}
                {isManager(user?.role) && (
                  <button className="topbar__menu-item" onClick={() => go("/audit")}>
                    <AuditIcon /> <span>Audit Log</span>
                  </button>
                )}
                {isAdmin(user?.role) && (
                  <button className="topbar__menu-item" onClick={() => go("/analytics")}>
                    <AnalyticsIcon /> <span>Analytics</span>
                  </button>
                )}
                <button className="topbar__menu-item" onClick={() => go("/knowledge/category/archive")}>
                  <ArchiveIcon /> <span>Archive</span>
                </button>
                <button className="topbar__menu-item" onClick={() => go("/settings")}>
                  <SettingsIcon /> <span>Settings</span>
                </button>
                <button className="topbar__menu-item topbar__menu-item--danger" onClick={signOut}>
                  <SignOutIcon /> <span>Sign out</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}

function TeamIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function AuditIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="14 2 14 8 20 8" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="16" y1="13" x2="8" y2="13" strokeLinecap="round" />
      <line x1="16" y1="17" x2="8" y2="17" strokeLinecap="round" />
      <polyline points="10 9 9 9 8 9" strokeLinecap="round" />
    </svg>
  );
}
function SignOutIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ArchiveIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
      <polyline points="21 8 21 21 3 21 3 8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="1" y="3" width="22" height="5" rx="1" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="10" y1="12" x2="14" y2="12" strokeLinecap="round" />
    </svg>
  );
}
function AnalyticsIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="18" y1="20" x2="18" y2="10" strokeLinecap="round" />
      <line x1="12" y1="20" x2="12" y2="4" strokeLinecap="round" />
      <line x1="6" y1="20" x2="6" y2="14" strokeLinecap="round" />
    </svg>
  );
}
function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 13.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.2a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H1a2 2 0 0 1 0-4h.2A1.6 1.6 0 0 0 2.9 8a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 8 3.6a1.6 1.6 0 0 0 1-1.5V2a2 2 0 0 1 4 0v.2A1.6 1.6 0 0 0 16 3.6a1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V8a1.6 1.6 0 0 0 1.5 1H23a2 2 0 0 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1z" />
    </svg>
  );
}
