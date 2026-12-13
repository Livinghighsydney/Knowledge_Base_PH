export default function StatusDot({ active }) {
  return (
    <span className={`status ${active ? "status--on" : "status--off"}`}>
      <span className="status__dot" />
      {active ? "Active" : "Pending"}
    </span>
  );
}
