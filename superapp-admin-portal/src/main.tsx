import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AuthProvider } from "./lib/auth-context";
import { CssBaseline } from "@mui/material";
import { ThemeProvider, NotificationProvider } from "./context";
import App from "./App";
import "./lib/i18n";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <CssBaseline />
        <NotificationProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </NotificationProvider>
    </ThemeProvider>
  </StrictMode>,
);
