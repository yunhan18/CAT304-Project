export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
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
