// Living High logomark: a roof over an "H" (home + high), with a small accent
// dot. Drawn in currentColor so it sits on the blue gradient tile (topbar) and
// on the dark glass tile (login panel).
export default function BrandMark({ size = 22 }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 11.2 12 4.5l8.5 6.7" />
      <path d="M7.5 11v8.5M16.5 11v8.5M7.5 15.2h9" />
      <circle cx="19.6" cy="4.6" r="1.5" fill="var(--cyan-300, #7ddcf5)" stroke="none" />
    </svg>
  );
}
