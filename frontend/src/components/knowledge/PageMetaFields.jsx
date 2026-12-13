import TextField from "../ui/TextField.jsx";
import SuburbSelect from "./SuburbSelect.jsx";
import { DEPARTMENTS, departmentLabel } from "../../constants/departments.js";
import { ModuleIcon } from "../../constants/moduleIcons.jsx";
import { useModules } from "../../context/ModulesContext.jsx";

// Title + type-specific structured fields for a page.
// - `categoryFixed`  locks the parent category (set by the add context).
// - `canClassify`    (managers, when editing) reveals the Category selector.
// - `showLock`       reveals the mandatory Open/Locked access control.
// - `parentLocked`   all inherited fields (department, category, access) are
//                    read-only because this page is a sub-page of another.
export default function PageMetaFields({ form, setField, editable, canClassify, categoryFixed, showLock, parentLocked = false }) {
  const ro = !editable;
  const isDept = form.type === "department";
  const access = form.visibility || "general";
  const teamName = form.department ? departmentLabel(form.department) : null;
  const { modules, bySlug } = useModules();
  const currentMod = bySlug[form.category];
  // A managers-only (locked) module: its pages are always restricted; the only
  // way to give a staff member access is a per-document assignment.
  const moduleLocked = currentMod?.staff_access === false;
  return (
    <div className="pe-meta">
      <TextField
        id="title"
        data-tour="pe-title"
        label="Title"
        placeholder={form.type === "building" ? "e.g. 12 Park Lane" : "Page title"}
        value={form.title}
        onChange={(e) => setField("title", e.target.value)}
        disabled={ro}
      />

      {form.type === "building" && (
        <div className="pe-grid">
          <TextField id="address" label="Address" value={form.address || ""}
            onChange={(e) => setField("address", e.target.value)} disabled={ro} />
          <SuburbSelect value={form.suburb} onChange={(v) => setField("suburb", v)} disabled={ro} />
          <TextField id="bedrooms" label="Bedrooms" type="number" min="0" value={form.bedrooms ?? ""}
            onChange={(e) => setField("bedrooms", e.target.value === "" ? null : Number(e.target.value))} disabled={ro} />
          <TextField id="bathrooms" label="Bathrooms" type="number" min="0" value={form.bathrooms ?? ""}
            onChange={(e) => setField("bathrooms", e.target.value === "" ? null : Number(e.target.value))} disabled={ro} />
        </div>
      )}

      {/* Owning department — required for department pages, optional elsewhere. */}
      <label className="field" data-tour="pe-team">
        <span className="field__label">
          {isDept ? "Department" : "Owning team"}
          {!isDept && access !== "team" && !parentLocked && <span className="field__hint"> (optional)</span>}
          {parentLocked && <span className="field__hint"> (inherited)</span>}
        </span>
        <select
          className="field__input"
          value={form.department || ""}
          onChange={(e) => setField("department", e.target.value || null)}
          disabled={ro || parentLocked}
        >
          <option value="">{isDept ? "Select a department…" : "Unassigned"}</option>
          {DEPARTMENTS.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
      </label>

      {/* Category. Fixed to the add context when creating; managers can move a
          page between categories only when editing an existing one. */}
      {categoryFixed ? (
        <div className="field" data-tour="pe-module">
          <span className="field__label">Module</span>
          <div className="field__static">
            <span className="field__static-icon"><ModuleIcon icon={currentMod?.icon} size={18} /></span>
            {currentMod?.label || form.category}
          </div>
        </div>
      ) : canClassify ? (
        <label className="field" data-tour="pe-module">
          <span className="field__label">Module</span>
          <select
            className="field__input"
            value={form.category || ""}
            onChange={(e) => setField("category", e.target.value || null)}
            disabled={ro}
          >
            <option value="">Auto (from type)</option>
            {modules.filter((m) => !m.removed).map((m) => (
              <option key={m.slug} value={m.slug}>{m.label}</option>
            ))}
          </select>
        </label>
      ) : null}

      {/* Access — mandatory Everyone / Team-only / Locked choice. Locked modules
          are always restricted; the toggle collapses to a fixed Locked state and
          access is granted only via per-document assignment (below the editor). */}
      {showLock && moduleLocked && (
        <div className="field" data-tour="pe-access">
          <span className="field__label">Access <span className="field__req">*</span></span>
          <div className="lock-locked">
            <span className="lock-opt__icon">🔒</span>
            <span className="lock-opt__text">
              <strong>Locked</strong>
              <small>Restricted module — Admins &amp; GMs only. Grant specific staff via “Assign to specific people”.</small>
            </span>
          </div>
        </div>
      )}
      {showLock && !moduleLocked && !parentLocked && (
        <div className="field" data-tour="pe-access">
          <span className="field__label">Access <span className="field__req">*</span></span>
          <div className="lock-toggle lock-toggle--3" role="radiogroup" aria-label="Access">
            <button
              type="button"
              className={`lock-opt ${access === "general" ? "lock-opt--on" : ""}`}
              onClick={() => setField("visibility", "general")}
              disabled={ro}
              aria-pressed={access === "general"}
            >
              <span className="lock-opt__icon">🌐</span>
              <span className="lock-opt__text">
                <strong>Everyone</strong>
                <small>All staff can see it</small>
              </span>
            </button>
            <button
              type="button"
              className={`lock-opt ${access === "team" ? "lock-opt--on lock-opt--team" : ""}`}
              onClick={() => setField("visibility", "team")}
              disabled={ro}
              aria-pressed={access === "team"}
            >
              <span className="lock-opt__icon">👥</span>
              <span className="lock-opt__text">
                <strong>Team only</strong>
                <small>{teamName ? `${teamName} team + managers` : "Pick an owning team below"}</small>
              </span>
            </button>
            <button
              type="button"
              className={`lock-opt ${access === "restricted" ? "lock-opt--on lock-opt--locked" : ""}`}
              onClick={() => setField("visibility", "restricted")}
              disabled={ro}
              aria-pressed={access === "restricted"}
            >
              <span className="lock-opt__icon">🔒</span>
              <span className="lock-opt__text">
                <strong>Locked</strong>
                <small>Admins &amp; GMs only</small>
              </span>
            </button>
          </div>
          {access === "team" && !teamName && (
            <p className="field__hint field__warn">Choose an owning team above for team-only access.</p>
          )}
        </div>
      )}
    </div>
  );
}
