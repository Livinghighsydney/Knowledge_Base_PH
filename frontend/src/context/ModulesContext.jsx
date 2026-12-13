import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { listModules } from "../api/modules.js";
import { listDepartments } from "../api/departments.js";
import { useAuth } from "./AuthContext.jsx";

const ModulesContext = createContext(null);

// Loads the knowledge-base modules the current user can access, once per login,
// and exposes a `refresh()` so the management UI can update the list after a
// create/edit/delete. Also loads the editable department-tile overrides (label,
// icon, access, hidden) so the department grid can be managed like modules.
export function ModulesProvider({ children }) {
  const { user } = useAuth();
  const [modules, setModules] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setModules([]);
      setDepartments([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [mods, depts] = await Promise.all([
        listModules(),
        listDepartments().catch(() => []),
      ]);
      setModules(mods);
      setDepartments(depts);
    } catch {
      setModules([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Refresh only the department overrides — used by the department editor after
  // a save so the grid updates without refetching every module.
  const refreshDepartments = useCallback(async () => {
    try {
      setDepartments(await listDepartments());
    } catch {
      /* keep the previous list on a transient failure */
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const bySlug = useMemo(
    () => Object.fromEntries(modules.map((m) => [m.slug, m])),
    [modules]
  );

  // Department override keyed by enum value (e.g. "leasing"). Absent = defaults.
  const deptByValue = useMemo(
    () => Object.fromEntries(departments.map((d) => [d.value, d])),
    [departments]
  );

  // Memoize the context value so consumers don't re-render (and re-fetch in
  // their effects) every time an unrelated parent re-renders.
  const value = useMemo(
    () => ({ modules, bySlug, departments, deptByValue, loading, refresh, refreshDepartments }),
    [modules, bySlug, departments, deptByValue, loading, refresh, refreshDepartments]
  );

  return (
    <ModulesContext.Provider value={value}>
      {children}
    </ModulesContext.Provider>
  );
}

export const useModules = () =>
  useContext(ModulesContext) || {
    modules: [],
    bySlug: {},
    departments: [],
    deptByValue: {},
    loading: false,
    refresh: () => {},
    refreshDepartments: () => {},
  };
