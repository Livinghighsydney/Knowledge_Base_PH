import { useEffect, useMemo, useState } from "react";

import { getSuburbs } from "../../api/pages.js";
import { AREA_LABEL, AREA_LABEL_LOWER } from "../../constants/region.js";

// Area picker (the DB field is `suburb`; the UI label comes from region.js):
// choose an existing area, or "+ Add new area…" to type one. A new area needs no
// setup — the Properties page groups by whatever value a page carries, so a new
// value simply appears as its own group.
export default function SuburbSelect({ value, onChange, disabled }) {
  const [subs, setSubs] = useState([]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    getSuburbs().then(setSubs).catch(() => setSubs([]));
  }, []);

  // Always keep the current value selectable, even if it's not in the list yet.
  const options = useMemo(() => {
    const set = new Set(subs);
    if (value) set.add(value);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [subs, value]);

  if (adding) {
    return (
      <label className="field">
        <span className="field__label">{AREA_LABEL}</span>
        <div className="suburb-add">
          <input
            className="field__input"
            autoFocus
            placeholder={`New ${AREA_LABEL_LOWER} name`}
            value={value || ""}
            onChange={(e) => onChange(e.target.value || null)}
            disabled={disabled}
          />
          <button type="button" className="suburb-link" onClick={() => setAdding(false)}>
            Choose from list
          </button>
        </div>
      </label>
    );
  }

  return (
    <label className="field">
      <span className="field__label">{AREA_LABEL}</span>
      <select
        className="field__input"
        value={value || ""}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.value === "__new__") {
            setAdding(true);
            onChange("");
          } else {
            onChange(e.target.value || null);
          }
        }}
      >
        <option value="">Unassigned</option>
        {options.map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
        <option value="__new__">+ Add new {AREA_LABEL_LOWER}…</option>
      </select>
    </label>
  );
}
