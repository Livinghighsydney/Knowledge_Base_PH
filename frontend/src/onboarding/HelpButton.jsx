import { useOnboarding } from "./OnboardingContext.jsx";

// The persistent "?" control in the top bar. Replays the whole guide (welcome +
// tour) on demand, from anywhere in the app.
export default function HelpButton() {
  const { start, active } = useOnboarding();

  return (
    <button
      className="topbar__help"
      data-tour="help"
      onClick={start}
      disabled={active}
      title="Replay the guided tour"
      aria-label="Replay the guided tour"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9" />
        <path d="M9.2 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.8 2.5-2.8 4" strokeLinecap="round" />
        <circle cx="12" cy="17.4" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    </button>
  );
}
