// Label + input wrapper with an optional inline validation message.
export function Field({ label, children, error }) {
  return (
    <label className={`field${error ? " field-invalid" : ""}`}>
      <span>{label}</span>
      {children}
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}

// Status pill; the CSS class is derived from the text, e.g. "Not marked" -> "not-marked".
export function Badge({ children }) {
  return (
    <span
      className={"badge " + String(children).replaceAll(" ", "-").toLowerCase()}
    >
      {children}
    </span>
  );
}
