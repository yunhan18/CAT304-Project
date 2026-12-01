import { useCallback, useEffect, useState } from "react";
import AuthPage from "./AuthPage";
import AccountSettings from "./AccountSettings";
import {
  authMessage,
  registerFirebase,
  requestPasswordReset,
  verifyResetCode,
  resetPassword,
  requestEmailChange,
} from "./firebase";
import { api } from "./api";
import "./ModuleAccount.css";

function readResetCode() {
  const params = new URLSearchParams(window.location.search);
  return params.get("mode") === "resetPassword" ? params.get("oobCode") || "" : "";
}

export const hasResetCode = () => Boolean(readResetCode());

function clearResetCode() {
  const url = new URL(window.location.href);
  if (!readResetCode()) return;
  for (const key of ["mode", "oobCode", "apiKey", "lang", "continueUrl"]) {
    url.searchParams.delete(key);
  }
  window.history.replaceState(window.history.state, "", url);
}

export function SignInView({ authError, onAuthenticated }) {
  const [resetCode, setResetCode] = useState(readResetCode);
  const clearCode = useCallback(() => {
    clearResetCode();
    setResetCode("");
  }, []);
  return (
    <main className="ua-account">
      <AuthPage
        authError={authError}
        onLogin={async (credentials) => {
          await api("login", credentials);
          await onAuthenticated();
        }}
        onRegister={async (profile, password) => {
          await registerFirebase(profile.email, password);
          await api("account/register", profile);
          await onAuthenticated();
        }}
        onResetPassword={requestPasswordReset}
        onVerifyResetCode={verifyResetCode}
        onConfirmResetPassword={resetPassword}
        initialResetCode={resetCode}
        onClearResetCode={clearCode}
      />
    </main>
  );
}

const themeQuery = "(prefers-color-scheme: dark)";

export function AccountView({ user, onRefresh, onLogout }) {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("uniattend-account-theme") || "system";
    } catch {
      return "system";
    }
  });
  const [systemDark, setSystemDark] = useState(() => matchMedia(themeQuery).matches);
  useEffect(() => {
    const query = matchMedia(themeQuery);
    const update = (event) => setSystemDark(event.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <div className="ua-account" data-theme={theme === "system" ? (systemDark ? "dark" : "light") : theme}>
      <AccountSettings
        currentUser={user}
        theme={theme}
        onThemeChange={(value) => {
          setTheme(value);
          try {
            localStorage.setItem("uniattend-account-theme", value);
          } catch {
            // The selected theme remains active for this visit.
          }
        }}
        onUpdateProfile={async (profile, password) => {
          try {
            const emailChanged = profile.email !== (user.email || "").toLowerCase();
            if (emailChanged) {
              await requestEmailChange(profile.email, password);
            }
            await api("account/profile", { name: profile.name, department: profile.department });
            await onRefresh();
            return {
              message: emailChanged
                ? "Profile saved. Check your new email address for the verification link, then sign in again."
                : "Profile updated successfully.",
            };
          } catch (error) {
            return { error: authMessage(error) };
          }
        }}
        onChangePassword={async (current, password) => {
          try {
            await api("password", { current, password });
            return {};
          } catch (error) {
            return { error: error.message };
          }
        }}
        onLogout={onLogout}
      />
    </div>
  );
}
