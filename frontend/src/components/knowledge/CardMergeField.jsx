import { useMemo, useState } from "react";

import { mergeCards } from "../../api/modules.js";
import { useModules } from "../../context/ModulesContext.jsx";
import { DEPARTMENTS } from "../../constants/departments.js";
import { ModuleIcon } from "../../constants/moduleIcons.jsx";

// Inline "merge this card into another" control, shown inside a card's Edit
// modal. Picking a target and confirming moves every document from `self` into
// the target, then the source card is removed from the grid (for everyone —
// there is no restore). Works across kinds (module ↔ department tile).
const enc = (c) => `${c.kind}::${c.ref}`;

export default function CardMergeField({ self, onMerged }) {
  const { modules, deptByValue } = useModules();
  const [targetKey, setTargetKey] = useState("");
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState("");

  // Every card that can be a target: flat, still-present modules + non-hidden
  // department tiles, excluding the card being edited.
  const targets = useMemo(() => {
    const deptIcon = modules.find((m) => m.grouping === "department")?.icon || "sitemap";
    const mods = modules
      .filter((m) => m.grouping !== "department" && !m.removed)
      .map((m) => ({ kind: "module", ref: m.slug, label: m.label, icon: m.icon }));
    const depts = DEPARTMENTS.filter((d) => !deptByValue[d.value]?.hidden).map((d) => ({
      kind: "department",
      ref: d.value,
      label: deptByValue[d.value]?.label || d.label,
      icon: deptByValue[d.value]?.icon || deptIcon,
    }));
    return [...mods, ...depts].filter((c) => !(c.kind === self.kind && c.ref === self.ref));
  }, [modules, deptByValue, self]);

  const byKey = useMemo(() => Object.fromEntries(targets.map((c) => [enc(c), c])), [targets]);
  const target = byKey[targetKey];

  async function submit() {
    if (!target || merging) return;
    if (
      !window.confirm(
        `Merge everything from “${self.label}” into “${target.label}”? ` +
          `All of its documents move into “${target.label}” and the “${self.label}” card is removed. ` +
          `This can’t be undone from the app.`
      )
    )
      return;
    setMerging(true);
    setError("");
    try {
      await mergeCards(
        { kind: self.kind, ref: self.ref },
        { kind: target.kind, ref: target.ref }
      );
      onMerged?.({ kind: target.kind, ref: target.ref });
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not merge these cards.");
      setMerging(false);
    }
  }

  return (
    <div className="field mm-merge">
      <span className="field__label">Merge into another card</span>
      <small className="field__hint mm-merge__hint">
        Moves every document from this card into the one you pick, then removes this card.
      </small>
      <div className="mm-merge__row">
        <select
          className="field__input"
          value={targetKey}
          onChange={(e) => {
            setTargetKey(e.target.value);
            setError("");
          }}
        >
          <option value="">Choose a card…</option>
          {targets.map((c) => (
            <option key={enc(c)} value={enc(c)}>
              {c.label}
              {c.kind === "department" ? " (department)" : ""}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={submit}
          disabled={!target || merging}
        >
          {merging ? "Merging…" : "Merge"}
        </button>
      </div>
      {target && (
        <p className="merge-preview mm-merge__preview">
          <span className="merge-preview__chip">
            <ModuleIcon icon={self.icon} size={16} /> {self.label}
          </span>
          <span className="merge-preview__arrow" aria-hidden="true">→</span>
          <span className="merge-preview__chip">
            <ModuleIcon icon={target.icon} size={16} /> {target.label}
          </span>
        </p>
      )}
      {error && <p className="login__error">{error}</p>}
    </div>
  );
}
