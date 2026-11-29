import { useEffect, useState } from "react";
import { ArrowLeft, KeyRound, Mail, ScanFace } from "lucide-react";

export default function AuthPage({
  accounts,
  onLogin,
  onRegister,
  onResetPassword,
  onVerifyResetCode,
  onConfirmResetPassword,
  initialResetCode = "",
  onClearResetCode,
  onBack,
  initialRole = "student",
  authError = "",
}) {
  const [mode, setMode] = useState(
    initialResetCode ? "reset" : "login"
  ); // "login" | "signup" | "forgot" | "reset"
  const [form, setForm] = useState({
    name: "",
    email: "",
    idNumber: "",
    role: initialRole === "lecturer" ? "lecturer" : "student",
    department: "",
    password: "",
    confirmPassword: "",
    newPassword: "",
    confirmNewPassword: "",
  });
  const [resetEmailForCode, setResetEmailForCode] = useState("");
  const [verifyingCode, setVerifyingCode] = useState(Boolean(initialResetCode));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!initialResetCode || !onVerifyResetCode) {
      setVerifyingCode(false);
      return;
    }

    let cancelled = false;
    setVerifyingCode(true);
    setError("");
    setMessage("");

    onVerifyResetCode(initialResetCode)
      .then((verifiedEmail) => {
        if (cancelled) return;
        setResetEmailForCode(verifiedEmail ?? "");
        setMode("reset");
      })
      .catch(() => {
        if (cancelled) return;
        setError(
          "This password reset link is invalid or has expired. Please request a new reset link."
        );
        setMode("forgot");
        onClearResetCode?.();
      })
      .finally(() => {
        if (!cancelled) {
          setVerifyingCode(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialResetCode, onVerifyResetCode, onClearResetCode]);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError("");
    setMessage("");
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setMessage("");
    if (nextMode !== "reset") {
      onClearResetCode?.();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();

    if (mode === "forgot") {
      if (!email) {
        setError("Please enter your university email address.");
        return;
      }

      setSubmitting(true);
      setError("");
      setMessage("");

      try {
        await onResetPassword(email);
        setMessage(
          `Password reset link sent to ${email}. Please check your email inbox (and spam folder) to set a new password.`
        );
      } catch (resetError) {
        if (resetError.code === "auth/invalid-email") {
          setError("Please enter a valid email address.");
        } else if (resetError.code === "auth/user-not-found") {
          setError("No account was found with this email address.");
        } else if (resetError.code === "auth/too-many-requests") {
          setError("Too many reset requests. Please wait a moment and try again.");
        } else {
          setError(resetError.message || "Unable to send password reset email.");
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === "reset") {
      if (form.newPassword.length < 6) {
        setError("New password must be at least 6 characters.");
        return;
      }
      if (form.newPassword !== form.confirmNewPassword) {
        setError("New passwords do not match.");
        return;
      }

      setSubmitting(true);
      setError("");
      setMessage("");

      try {
        await onConfirmResetPassword(initialResetCode, form.newPassword);
        onClearResetCode?.();
        setForm((prev) => ({
          ...prev,
          email: resetEmailForCode || prev.email,
          password: "",
          newPassword: "",
          confirmNewPassword: "",
        }));
        setMode("login");
        setMessage("Your password has been updated. Please sign in with your new password.");
      } catch (confirmError) {
        if (
          confirmError.code === "auth/expired-action-code" ||
          confirmError.code === "auth/invalid-action-code"
        ) {
          setError(
            "This password reset link has expired or was already used. Request a new link below."
          );
          setMode("forgot");
          onClearResetCode?.();
        } else if (confirmError.code === "auth/weak-password") {
          setError("Password must be at least 6 characters.");
        } else {
          setError(confirmError.message || "Unable to update password.");
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === "login") {
      setSubmitting(true);
      try {
        await onLogin({ email, password: form.password });
      } catch (loginError) {
        setError(
          loginError.code === "auth/invalid-credential" ||
            loginError.code === "auth/user-not-found" ||
            loginError.code === "auth/wrong-password"
            ? "Invalid email or password."
            : loginError.message
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Sign-up validation
    if (!form.name.trim() || !email || !form.idNumber.trim()) {
      setError("Please fill in all required fields.");
      return;
    }
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (accounts.some((acc) => acc.email.toLowerCase() === email)) {
      setError("An account with this email already exists.");
      return;
    }

    const newUser = {
      name: form.name.trim(),
      email,
      idNumber: form.idNumber.trim().toUpperCase(),
      role: form.role, // "student" | "lecturer"
      department: form.department.trim() || "Computer Science",
      status: "Active",
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setSubmitting(true);
    try {
      await onRegister(newUser, form.password);
      setMessage("Account created! Signing you in...");
    } catch (registrationError) {
      setError(
        registrationError.code === "auth/email-already-in-use"
          ? "An account with this email already exists."
          : registrationError.message
      );
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (role) => {
    const sample = accounts.find((a) => a.role === role && a.status === "Active");
    if (!sample) return;
    setMode("login");
    setForm((prev) => ({ ...prev, email: sample.email, password: sample.password }));
    setError("");
    setMessage("");
  };

  const subtitle =
    mode === "forgot"
      ? "Enter your university email and we'll send you a password reset link"
      : mode === "reset"
        ? resetEmailForCode
          ? `Create a new password for ${resetEmailForCode}`
          : "Create a new password for your account"
        : mode === "login"
          ? "Sign in to access your attendance portal"
          : "Create a student or lecturer account";

  return (
    <div className="ua-auth-wrapper">
      <div className="ua-auth-card">
        {mode === "forgot" || mode === "reset" ? (
          <button
            type="button"
            className="ua-back-link"
            onClick={() => switchMode("login")}
          >
            <ArrowLeft size={16} />
            Back to sign in
          </button>
        ) : (
          onBack && (
            <button type="button" className="ua-back-link" onClick={onBack}>
              <ArrowLeft size={16} />
              Back to home
            </button>
          )
        )}

        <div className="ua-auth-header">
          <div className="ua-brand-row">
            <div className="brand-icon">
              <ScanFace size={23} />
            </div>
            <h1 className="ua-brand">UniAttend</h1>
          </div>
          <p className="ua-muted">{subtitle}</p>
        </div>

        {(mode === "login" || mode === "signup") && (
          <div className="ua-tab-group">
            <button
              type="button"
              className={`ua-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Login
            </button>
            <button
              type="button"
              className={`ua-tab ${mode === "signup" ? "active" : ""}`}
              onClick={() => switchMode("signup")}
            >
              Sign Up
            </button>
          </div>
        )}

        {(error || (mode !== "forgot" && mode !== "reset" && authError)) && (
          <div className="ua-alert ua-alert-error">
            {error || authError}
          </div>
        )}
        {message && <div className="ua-alert ua-alert-success">{message}</div>}

        {mode === "reset" && verifyingCode ? (
          <p className="ua-muted">Verifying your password reset link...</p>
        ) : (
          <form onSubmit={handleSubmit} className="ua-form">
            {mode === "signup" && (
              <>
                <div className="ua-field">
                  <label>Account Type</label>
                  <select name="role" value={form.role} onChange={handleChange}>
                    <option value="student">Student</option>
                    <option value="lecturer">Lecturer</option>
                  </select>
                </div>

                <div className="ua-field">
                  <label>Full Name</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="e.g. Aina Sofea"
                    value={form.name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="ua-form-row">
                  <div className="ua-field">
                    <label>{form.role === "lecturer" ? "Staff ID" : "Matric / Student ID"}</label>
                    <input
                      type="text"
                      name="idNumber"
                      placeholder={form.role === "lecturer" ? "LEC-1042" : "STU-24018"}
                      value={form.idNumber}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  <div className="ua-field">
                    <label>Faculty / School</label>
                    <input
                      type="text"
                      name="department"
                      placeholder="Computer Science"
                      value={form.department}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </>
            )}

            {mode !== "reset" && (
              <div className="ua-field">
                <label>University Email</label>
                <input
                  type="email"
                  name="email"
                  placeholder="name@uniattend.edu"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </div>
            )}

            {(mode === "login" || mode === "signup") && (
              <div className="ua-field">
                <div className="ua-label-row">
                  <label>Password</label>
                  {mode === "login" && onResetPassword && (
                    <button
                      type="button"
                      className="ua-forgot-link"
                      onClick={() => switchMode("forgot")}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  name="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={handleChange}
                  required
                />
              </div>
            )}

            {mode === "signup" && (
              <div className="ua-field">
                <label>Confirm Password</label>
                <input
                  type="password"
                  name="confirmPassword"
                  placeholder="••••••••"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  required
                />
              </div>
            )}

            {mode === "reset" && (
              <>
                <div className="ua-field">
                  <label>New Password</label>
                  <input
                    type="password"
                    name="newPassword"
                    placeholder="At least 6 characters"
                    value={form.newPassword}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="ua-field">
                  <label>Confirm New Password</label>
                  <input
                    type="password"
                    name="confirmNewPassword"
                    placeholder="Re-enter new password"
                    value={form.confirmNewPassword}
                    onChange={handleChange}
                    required
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              className="ua-btn ua-btn-primary ua-btn-full"
              disabled={submitting}
            >
              {submitting ? (
                "Please wait..."
              ) : mode === "forgot" ? (
                <>
                  <Mail size={16} />
                  Send Reset Link
                </>
              ) : mode === "reset" ? (
                <>
                  <KeyRound size={16} />
                  Update Password
                </>
              ) : mode === "login" ? (
                "Sign In"
              ) : (
                "Create Account"
              )}
            </button>

            {mode === "forgot" && (
              <button
                type="button"
                className="ua-btn ua-btn-ghost ua-btn-full"
                onClick={() => switchMode("login")}
              >
                Return to Sign In
              </button>
            )}
          </form>
        )}

        {mode === "login" && (
          <div className="ua-demo-box">
            <span className="ua-muted">Quick Demo Fill:</span>
            <div className="ua-demo-actions">
              <button type="button" className="ua-btn ua-btn-ghost" onClick={() => quickFill("admin")}>
                Admin
              </button>
              <button type="button" className="ua-btn ua-btn-ghost" onClick={() => quickFill("lecturer")}>
                Lecturer
              </button>
              <button type="button" className="ua-btn ua-btn-ghost" onClick={() => quickFill("student")}>
                Student
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}