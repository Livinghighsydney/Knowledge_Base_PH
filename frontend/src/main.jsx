import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ModulesProvider } from "./context/ModulesContext.jsx";
import { OnboardingProvider } from "./onboarding/OnboardingContext.jsx";
import { applyRegionTheme } from "./constants/region.js";

import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/login.css";
import "./styles/dashboard.css";
import "./styles/components.css";
import "./styles/knowledge.css";
import "./styles/onboarding.css";
import "./styles/mobile.css";
import "highlight.js/styles/github-dark.css";

applyRegionTheme();

const app = (
  <BrowserRouter>
    <AuthProvider>
      <ModulesProvider>
        <OnboardingProvider>
          <App />
        </OnboardingProvider>
      </ModulesProvider>
    </AuthProvider>
  </BrowserRouter>
);

ReactDOM.createRoot(document.getElementById("root")).render(
  import.meta.env.DEV ? <React.StrictMode>{app}</React.StrictMode> : app
);
