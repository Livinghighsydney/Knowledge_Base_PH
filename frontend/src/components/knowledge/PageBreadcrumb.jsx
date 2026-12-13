import { useNavigate } from "react-router-dom";

// Shows a "← Parent Title" back-link for child pages.
// Renders nothing when parentId is absent.
export default function PageBreadcrumb({ parentId, parentTitle }) {
  const navigate = useNavigate();
  if (!parentId) return null;

  return (
    <button
      type="button"
      className="pe-back"
      onClick={() => navigate(`/knowledge/${parentId}`)}
      title={`Back to ${parentTitle || "parent page"}`}
    >
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="15 18 9 12 15 6" />
      </svg>
      {parentTitle || "Parent page"}
    </button>
  );
}
