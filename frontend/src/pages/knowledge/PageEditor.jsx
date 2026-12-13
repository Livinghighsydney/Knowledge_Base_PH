import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import { createPage, deletePage, getPage, updatePage, listChildren, orphanChildren } from "../../api/pages.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useModules } from "../../context/ModulesContext.jsx";
import { DEMO_EDITOR } from "../../onboarding/demoData.js";
import Button from "../../components/ui/Button.jsx";
import RichTextEditor from "../../components/knowledge/RichTextEditor.jsx";
import PageMetaFields from "../../components/knowledge/PageMetaFields.jsx";
import AssigneePicker from "../../components/knowledge/AssigneePicker.jsx";
import PageTypeBadge from "../../components/knowledge/PageTypeBadge.jsx";
import PageBreadcrumb from "../../components/knowledge/PageBreadcrumb.jsx";
import ChildrenWarningModal from "../../components/knowledge/ChildrenWarningModal.jsx";

const isManager = (role) => role === "gm" || role === "admin" || role === "super_admin";
const blank = (type) => ({ type, title: "", content: "", address: "", suburb: "", bedrooms: null, bathrooms: null, department: null, category: null, visibility: null, assignees: [] });

export default function PageEditor() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { bySlug } = useModules();
  const editing = Boolean(id);
  // Guided-tour preview: prefilled sample content, and saving is disabled.
  const demo = search.get("demo") === "1";
  // When creating a sub-page, ?parent=<id> is in the URL.
  const parentIdParam = search.get("parent") ? Number(search.get("parent")) : null;

  const [form, setForm] = useState(() => {
    if (demo) return { ...blank("building"), ...DEMO_EDITOR };
    const type = search.get("type") || "building";
    // Category is fixed at creation: from the category page, or derived from
    // the page type when created via the top-level "+ New page" menu.
    const derived = type === "building" ? "properties" : type === "department" ? "departments" : "company";
    const cat = search.get("category") || derived;
    const lockedCat = cat === "employees" || cat === "policies";
    // From a department drill-down, the owning team is pre-filled.
    const dept = search.get("department") || null;
    return {
      ...blank(type),
      category: cat,
      department: dept,
      visibility: lockedCat ? "restricted" : "general",
    };
  });
  const [loading, setLoading] = useState(editing || Boolean(parentIdParam && !editing));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Breadcrumb info for sub-pages: set when editing a child OR creating one.
  const [parentInfo, setParentInfo] = useState(null);
  const [childWarning, setChildWarning] = useState(null); // null | [{id, title}]
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (!editing) return;
    getPage(id)
      .then((p) => {
        setForm({ ...blank(p.type), ...p, content: p.content || "" });
        // If this is a child page, store parent info for the breadcrumb.
        if (p.parent_id) setParentInfo({ id: p.parent_id, title: p.parent_title });
      })
      .catch(() => setError("Could not load this page."))
      .finally(() => setLoading(false));
  }, [id]);

  // When creating a sub-page, load the parent to show breadcrumb + inherit fields.
  useEffect(() => {
    if (editing || !parentIdParam) return;
    getPage(parentIdParam)
      .then((parent) => {
        setParentInfo({ id: parent.id, title: parent.title });
        setForm((f) => ({
          ...f,
          category: parent.category,
          department: parent.department,
        }));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [parentIdParam, editing]);

  // A managers-only (locked) module forces restricted access — for new AND
  // existing pages — so its access can only ever be granted per-document via
  // assignment (never Everyone/Team). Keeping visibility=restricted also stops
  // the save step from clearing assignees (which it does for "Everyone").
  const catModule = bySlug[form.category];
  useEffect(() => {
    if (catModule?.staff_access === false && form.visibility !== "restricted") {
      setForm((f) => ({ ...f, visibility: "restricted" }));
    }
  }, [catModule, form.visibility]);

  // Editable unless it's a WordPress page, or the server says this user may only
  // view it (e.g. a view-level per-document assignee). `can_edit` comes from the
  // page API; it's absent when creating, so default to editable.
  const canEdit = form.type !== "wordpress" && (form.can_edit ?? true);
  const canClassify = isManager(user?.role); // move a page between categories (when editing)
  const categoryFixed = !editing; // parent category is locked to the add context
  const showLock = !editing || canClassify; // lock choice: at creation, or managers editing
  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // silent=true: save without navigating (used by "Add sub-page" on new pages).
  // Returns the created/updated page, or null on validation/server error.
  async function save({ silent = false } = {}) {
    setError("");
    if (demo) return setError("Guided-tour preview — nothing is saved. Continue the tour, or press Esc to exit.");
    if (!form.title.trim()) { setError("Title is required."); return null; }
    if (form.type === "building" && !form.address?.trim()) { setError("Building pages need an address."); return null; }
    if (form.type === "department" && !form.department) { setError("Department pages need a department."); return null; }
    if (form.visibility === "team" && !form.department) { setError("Team-only access needs an owning team."); return null; }

    setSaving(true);
    try {
      const body = {
        title: form.title, content: form.content,
        address: form.address, suburb: form.suburb,
        bedrooms: form.bedrooms, bathrooms: form.bathrooms,
        department: form.department,
      };
      if (!editing || canClassify) body.category = form.category;
      if (showLock) body.visibility = form.visibility || "general";
      if (canClassify) {
        const vis = form.visibility || "general";
        body.assignees = vis === "general"
          ? []
          : (form.assignees || []).map((a) => ({ user_id: a.user_id, level: a.level }));
      }
      if (editing) {
        const updated = await updatePage(id, body);
        if (!silent) navigate(`/knowledge/${id}`);
        return updated;
      } else {
        const payload = { type: form.type, ...body };
        if (parentIdParam) payload.parent_id = parentIdParam;
        const created = await createPage(payload);
        if (!silent) navigate(created?.id ? `/knowledge/${created.id}` : "/knowledge");
        return created;
      }
    } catch (err) {
      setError(err?.response?.data?.detail?.[0]?.msg || err?.response?.data?.detail || "Could not save the page.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    const kids = await listChildren(id);
    if (kids.length > 0) {
      setChildWarning(kids);
      return;
    }
    if (!window.confirm("Delete this page? This cannot be undone.")) return;
    await deletePage(id);
    navigate("/knowledge");
  }

  // Keep children (promote to root), then delete parent.
  async function handleDeleteKeepChildren() {
    setActionBusy(true);
    try {
      await orphanChildren(id);
      await deletePage(id);
      navigate("/knowledge");
    } finally {
      setActionBusy(false);
      setChildWarning(null);
    }
  }

  // Delete all children, then the parent.
  async function handleDeleteCascade() {
    setActionBusy(true);
    try {
      await Promise.all(childWarning.map((c) => deletePage(c.id)));
      await deletePage(id);
      navigate("/knowledge");
    } finally {
      setActionBusy(false);
      setChildWarning(null);
    }
  }

  if (loading) return <div className="page"><div className="table__empty">Loading…</div></div>;

  return (
    <div className="page pe">
      {parentInfo && (
        <PageBreadcrumb parentId={parentInfo.id} parentTitle={parentInfo.title} />
      )}
      <div className="pe-top">
        <PageTypeBadge type={form.type} />
        {!form.parent_id && canEdit && !demo && (
          <Button
            variant="ghost"
            onClick={async () => {
              let pageId = id;
              if (!editing) {
                // Save the current page first so we have an ID to parent against.
                const created = await save({ silent: true });
                if (!created?.id) return;
                pageId = created.id;
              }
              window.open(
                `/knowledge/new?parent=${pageId}&type=${form.type || "general"}${form.department ? `&department=${form.department}` : ""}${form.category ? `&category=${form.category}` : ""}`,
                "_blank"
              );
            }}
          >
            + Add sub-page
          </Button>
        )}
      </div>

      {demo && (
        <div className="pe-demo-banner">
          <span className="pe-demo-banner__dot" />
          Guided-tour preview — this is a sample page. Nothing you change here is saved.
        </div>
      )}

      {!canEdit && (
        <p className="pe-readonly">
          {form.type === "wordpress" ? "Synced from WordPress — read-only." : "You don't have permission to edit this page."}
        </p>
      )}

      <div className="pe-card">
        <PageMetaFields form={form} setField={setField} editable={canEdit} canClassify={canClassify} categoryFixed={categoryFixed} showLock={showLock} parentLocked={Boolean(parentIdParam)} />
        {/* Assignment only makes sense when access is Team-only or Locked — for
            Everyone the doc is already global, so the picker is hidden. */}
        {canClassify && !demo && (form.visibility === "team" || form.visibility === "restricted") && (
          <AssigneePicker
            value={form.assignees || []}
            onChange={(next) => setField("assignees", next)}
            disabled={!canEdit}
            visibility={form.visibility}
            department={form.department}
          />
        )}
        <div className="pe-content" data-tour="pe-content">
          <span className="field__label">Content</span>
          <RichTextEditor
            key={id || "new"}
            content={form.content}
            editable={canEdit}
            onChange={(html) => setField("content", html)}
            pageId={editing ? Number(id) : null}
          />
        </div>


        {error && <p className="login__error">{error}</p>}

        {canEdit && (
          <div className="pe-actions">
            {editing && isManager(user?.role) && (
              <button className="pe-delete" onClick={remove}>Delete</button>
            )}
            <div className="pe-actions__right">
              <Button variant="ghost" onClick={() => navigate(editing ? `/knowledge/${id}` : "/knowledge")}>Cancel</Button>
              <Button data-tour="pe-save" onClick={save} loading={saving}>{editing ? "Save changes" : "Create page"}</Button>
            </div>
          </div>
        )}
      </div>

      {childWarning && (
        <ChildrenWarningModal
          action="delete"
          children={childWarning}
          busy={actionBusy}
          onKeep={handleDeleteKeepChildren}
          onCascade={handleDeleteCascade}
          onCancel={() => setChildWarning(null)}
        />
      )}
    </div>
  );
}
