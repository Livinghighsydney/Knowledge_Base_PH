export default function TextField({ label, hint, id, ...props }) {
  return (
    <label className="field" htmlFor={id}>
      <span className="field__label">{label}</span>
      <input id={id} className="field__input" {...props} />
      {hint && <span className="field__hint">{hint}</span>}
    </label>
  );
}
