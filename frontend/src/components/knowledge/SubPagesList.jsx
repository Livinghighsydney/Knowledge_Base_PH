import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listChildren } from "../../api/pages.js";

// Displays the direct sub-pages of a page and (optionally) an "Add sub-page" button.
// canAdd: show the button only when the viewer has edit permission.
export default function SubPagesList({ pageId, pageType, pageDepartment, pageCategory, canAdd = false }) {
  const navigate = useNavigate();
  const [children, setChildren] = useState(null);

  useEffect(() => {
    if (!pageId) return;
    listChildren(pageId).then(setChildren).catch(() => setChildren([]));
  }, [pageId]);

  const addSubPage = () => {
    const params = new URLSearchParams({
      parent: pageId,
      type: pageType || "general",
      ...(pageDepartment ? { department: pageDepartment } : {}),
      ...(pageCategory ? { category: pageCategory } : {}),
    });
    navigate(`/knowledge/new?${params}`);
  };

  return (
    <div className="sub-pages">
      <div className="sub-pages__header">
        <span className="sub-pages__title">Sub-pages</span>
        {canAdd && (
          <button type="button" className="sub-pages__add" onClick={addSubPage}>
            + Add sub-page
          </button>
        )}
      </div>

      {children === null && (
        <p className="sub-pages__empty">Loading…</p>
      )}

      {children !== null && children.length === 0 && (
        <p className="sub-pages__empty">No sub-pages yet.</p>
      )}

      {children !== null && children.length > 0 && (
        <ul className="sub-pages__list">
          {children.map((child) => (
            <li key={child.id} className="sub-pages__item">
              <button
                type="button"
                className="sub-pages__link"
                onClick={() => navigate(`/knowledge/${child.id}`)}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span className="sub-pages__name">{child.title}</span>
                <span className="sub-pages__date">
                  {new Date(child.updated_at).toLocaleDateString()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
