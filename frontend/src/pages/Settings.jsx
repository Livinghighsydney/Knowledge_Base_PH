import { useRef, useState } from "react";
import { motion } from "framer-motion";

import { useAuth } from "../context/AuthContext.jsx";
import { updateMyProfile, uploadAvatar } from "../api/users.js";
import Avatar from "../components/ui/Avatar.jsx";
import Button from "../components/ui/Button.jsx";
import TextField from "../components/ui/TextField.jsx";
import PasswordField from "../components/ui/PasswordField.jsx";
import RoleBadge from "../components/ui/RoleBadge.jsx";
import AvatarCropModal from "../components/team/AvatarCropModal.jsx";

const MAX_AVATAR_MB = 5;

export default function Settings() {
  const { user, setUser, changePassword } = useAuth();
  const fileRef = useRef(null);

  const [form, setForm] = useState({
    first_name: user?.first_name || "",
    last_name: user?.last_name || "",
    username: user?.username || "",
  });
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [cropFile, setCropFile] = useState(null); // pending image awaiting crop
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // Change-password section (independent from the profile form).
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSaved, setPwSaved] = useState(false);
  const setPwField = (key) => (e) => {
    setPw((p) => ({ ...p, [key]: e.target.value }));
    setPwSaved(false);
    setPwError("");
  };

  async function onChangePassword(e) {
    e.preventDefault();
    setPwError("");
    setPwSaved(false);
    if (pw.next.length < 8) return setPwError("New password must be at least 8 characters.");
    if (pw.next !== pw.confirm) return setPwError("New passwords don't match.");
    if (pw.next === pw.current) return setPwError("New password must be different from the current one.");
    setPwSaving(true);
    try {
      await changePassword(pw.current, pw.next);
      setPw({ current: "", next: "", confirm: "" });
      setPwSaved(true);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setPwError(detail || "Could not change your password.");
    } finally {
      setPwSaving(false);
    }
  }

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setSaved(false);
  };

  const dirty =
    form.first_name !== (user?.first_name || "") ||
    form.last_name !== (user?.last_name || "") ||
    form.username !== (user?.username || "") ||
    avatarUrl !== (user?.avatar_url || "");

  // Validate the pick, then open the adjust modal (upload happens on Apply).
  function onPickFile(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) return setError("Please choose an image file.");
    if (file.size > MAX_AVATAR_MB * 1024 * 1024)
      return setError(`Image must be under ${MAX_AVATAR_MB} MB.`);
    setCropFile(file);
  }

  // Receives the cropped square blob from the modal and uploads it.
  async function onCropApply(blob) {
    setCropFile(null);
    if (!blob) return;
    setError("");
    setUploading(true);
    try {
      const cropped = new File([blob], "avatar.jpg", { type: "image/jpeg" });
      const url = await uploadAvatar(cropped);
      setAvatarUrl(url);
      setSaved(false);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(detail || "Could not upload image. Media storage may not be configured.");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const uname = form.username.trim();
    if (uname && uname.length < 3) return setError("Username must be at least 3 characters.");
    setSaving(true);
    try {
      const updated = await updateMyProfile({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        username: uname,
        avatar_url: avatarUrl,
      });
      setUser(updated);
      setForm({
        first_name: updated.first_name || "",
        last_name: updated.last_name || "",
        username: updated.username || "",
      });
      setAvatarUrl(updated.avatar_url || "");
      setSaved(true);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(detail || "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  const displayName = form.username || `${form.first_name} ${form.last_name}`.trim() || user?.email;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2 className="page-head__title">Settings</h2>
          <p className="page-head__sub">Manage your profile and how you appear across the platform.</p>
        </div>
      </div>

      <motion.form
        className="settings-card"
        onSubmit={onSubmit}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Avatar block */}
        <div className="settings-avatar">
          <Avatar src={avatarUrl} name={displayName} email={user?.email} size={92} />
          <div className="settings-avatar__actions">
            <span className="settings-avatar__name">{displayName}</span>
            <div className="settings-avatar__btns">
              <button
                type="button"
                className="btn btn--ghost settings-avatar__btn"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? <span className="spin" /> : null}
                <span>{avatarUrl ? "Change photo" : "Upload photo"}</span>
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  className="settings-avatar__remove"
                  onClick={() => {
                    setAvatarUrl("");
                    setSaved(false);
                  }}
                  disabled={uploading}
                >
                  Remove
                </button>
              )}
            </div>
            <span className="settings-avatar__hint">JPG, PNG or GIF · up to {MAX_AVATAR_MB} MB</span>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={onPickFile}
          />
        </div>

        <div className="settings-grid">
          <TextField
            id="first_name"
            label="First name"
            type="text"
            autoComplete="given-name"
            placeholder="Jane"
            value={form.first_name}
            onChange={set("first_name")}
          />
          <TextField
            id="last_name"
            label="Last name"
            type="text"
            autoComplete="family-name"
            placeholder="Doe"
            value={form.last_name}
            onChange={set("last_name")}
          />
          <TextField
            id="username"
            label="Username"
            type="text"
            autoComplete="username"
            placeholder="jane.doe"
            hint="Optional. Shown as your name across the app. Must be unique."
            value={form.username}
            onChange={set("username")}
          />
          <label className="field">
            <span className="field__label">Email</span>
            <input className="field__input" value={user?.email || ""} disabled />
            <span className="field__hint">Your login email can't be changed here.</span>
          </label>
        </div>

        <div className="settings-foot">
          <div className="settings-foot__meta">
            <RoleBadge role={user?.role} />
            {saved && <span className="settings-saved">✓ Saved</span>}
            {error && <span className="login__error settings-error">{error}</span>}
          </div>
          <Button type="submit" loading={saving} disabled={!dirty || uploading}>
            Save changes
          </Button>
        </div>
      </motion.form>

      {/* Change password */}
      <motion.form
        className="settings-card"
        onSubmit={onChangePassword}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="settings-section-head">
          <h3 className="settings-section-title">Password</h3>
          <p className="settings-section-sub">
            Change your password. For your security, this signs you out of all other devices.
          </p>
        </div>

        <div className="settings-grid">
          <PasswordField
            id="current_password"
            label="Current password"
            autoComplete="current-password"
            placeholder="Your current password"
            value={pw.current}
            onChange={setPwField("current")}
            required
          />
          <span aria-hidden="true" />
          <PasswordField
            id="new_password"
            label="New password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={pw.next}
            onChange={setPwField("next")}
            required
          />
          <PasswordField
            id="confirm_password"
            label="Confirm new password"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            value={pw.confirm}
            onChange={setPwField("confirm")}
            required
          />
        </div>

        <div className="settings-foot">
          <div className="settings-foot__meta">
            {pwSaved && <span className="settings-saved">✓ Password updated</span>}
            {pwError && <span className="login__error settings-error">{pwError}</span>}
          </div>
          <Button
            type="submit"
            loading={pwSaving}
            disabled={!pw.current || !pw.next || !pw.confirm}
          >
            Update password
          </Button>
        </div>
      </motion.form>

      {cropFile && (
        <AvatarCropModal
          file={cropFile}
          maxMb={MAX_AVATAR_MB}
          onApply={onCropApply}
          onCancel={() => setCropFile(null)}
        />
      )}
    </div>
  );
}
