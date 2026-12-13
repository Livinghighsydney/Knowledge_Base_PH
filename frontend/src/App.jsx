import { Navigate, Route, Routes } from "react-router-dom";

import ProtectedRoute from "./routes/ProtectedRoute.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import AmbientBackground from "./components/common/AmbientBackground.jsx";
import DashboardLayout from "./components/layout/DashboardLayout.jsx";
import Login from "./pages/Login.jsx";
import AcceptInvite from "./pages/AcceptInvite.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import Team from "./pages/Team.jsx";
import KnowledgeList from "./pages/knowledge/KnowledgeList.jsx";
import CategoryView from "./pages/knowledge/CategoryView.jsx";
import PageEditor from "./pages/knowledge/PageEditor.jsx";
import PageView from "./pages/knowledge/PageView.jsx";
import AuditLog from "./pages/AuditLog.jsx";
import Analytics from "./pages/Analytics.jsx";
import Settings from "./pages/Settings.jsx";

export default function App() {
  const { booting } = useAuth();

  if (booting) {
    return <div className="app-loading">Living High Operations</div>;
  }

  return (
    <>
      <AmbientBackground />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/knowledge" replace />} />
          <Route path="/team" element={<Team />} />
          <Route path="/knowledge" element={<KnowledgeList />} />
          <Route path="/knowledge/new" element={<PageEditor />} />
          <Route path="/knowledge/category/:category/*" element={<CategoryView />} />
          <Route path="/knowledge/:id" element={<PageView />} />
          <Route path="/knowledge/:id/edit" element={<PageEditor />} />
          <Route path="/audit" element={<AuditLog />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/knowledge" replace />} />
      </Routes>
    </>
  );
}
