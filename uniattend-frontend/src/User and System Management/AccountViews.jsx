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

// Firebase's password-reset email links back here with ?mode=resetPassword&oobCode=...
function readResetCode() {
    const params = new URLSearchParams(window.location.search);
    return params.get("mode") === "resetPassword" ? params.get("oobCode") || "" : "";
}

export const hasResetCode = () => Boolean(readResetCode());

// Strips the Firebase action parameters from the address bar once they are no longer needed.
function clearResetCode() {
    if (!readResetCode()) return;
    const url = new URL(window.location.href);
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

                    // Create Firebase Authentication account
                    await registerFirebase(profile.email, password);


                    // Create Firestore user profile
                    const registration = await api(
                        "account/register",
                        profile
                    );


                    // Notify dashboard of new student registration
                    await onAuthenticated({

                        newStudentUid:
                            profile.role === "student" &&
                            typeof registration.uid === "string"

                                ? registration.uid

                                : null

                    });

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

// Theme preference ("light" | "dark" | "system") persisted in localStorage.
export function usePortalTheme() {
    const [theme, setTheme] = useState(() => {
        try {
            const value = localStorage.getItem("uniattend-account-theme");
            return ["light", "dark", "system"].includes(value) ? value : "light";
        } catch { return "light"; }
    });
    const [systemDark, setSystemDark] = useState(() => matchMedia(themeQuery).matches);

    // Follow OS dark-mode changes so the "system" theme stays current.
    useEffect(() => {
        const query = matchMedia(themeQuery);
        const update = (event) => setSystemDark(event.matches);
        update(query);
        query.addEventListener("change", update);
        return () => query.removeEventListener("change", update);
    }, []);

    function changeTheme(value) {
        setTheme(value);
        try { localStorage.setItem("uniattend-account-theme", value); } catch { /* session only */ }
    }

    return { theme, changeTheme, resolvedTheme: theme === "system" ? (systemDark ? "dark" : "light") : theme };
}

export function AccountView({ user, onRefresh, resolvedTheme }) {
    return (
        <div className="ua-account" data-theme={resolvedTheme}>
            <AccountSettings
                currentUser={user}
                onUpdateProfile={async (profile, password) => {
                    try {
                        const student = user.role === "student";
                        const emailChanged = !student && profile.email !== (user.email || "").toLowerCase();
                        // Firebase emails a verification link; the user must sign in again afterwards.
                        if (emailChanged) await requestEmailChange(profile.email, password);
                        await api("account/profile", student
                            ? { name: profile.name }
                            : { name: profile.name, department: profile.department });
                        await onRefresh();
                        return {
                            message: emailChanged
                                ? "Profile saved. Check your new email address for the verification link, then sign in again."
                                : "Profile updated successfully.",
                        };
                    } catch (error) { return { error: authMessage(error) }; }
                }}
                onChangePassword={async (current, password) => {
                    try {
                        await api("password", { current, password });
                        return {};
                    } catch (error) { return { error: error.message }; }
                }}
            />
        </div>
    );
}
