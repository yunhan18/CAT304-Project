export function Field({ label, children, error }) {
  return (
    <label className={`field${error ? " field-invalid" : ""}`}>
      <span>{label}</span>
      {children}
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}
export function Badge({ children }) {
  return (
    <span
      className={"badge " + String(children).replaceAll(" ", "-").toLowerCase()}
    >
      {children}
    </span>
  );
}
