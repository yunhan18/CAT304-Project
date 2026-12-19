import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, KeyRound, Mail, ScanFace, X } from "lucide-react";

export const STUDENT_FACULTIES = [
  "Computer Sciences",
  "Housing, Building and Planning",
  "Industrial Technology",
  "Pharmaceutical Sciences",
  "Biological Sciences",
  "Mathematical Sciences",
  "Physics",
  "Communication",
  "Educational Studies",
  "Management",
  "Business",
  "Arts",
  "Humanities",
  "Languages, Literacies and Translation",
  "Social Sciences",
  "Aerospace Engineering",
  "Chemical Engineering",
  "Civil Engineering",
  "Electrical and Electronic Engineering",
  "Materials and Mineral Resources Engineering",
  "Mechanical Engineering",
  "Dental Sciences",
  "Health Sciences",
  "Medical Sciences",
];

function FacultySelect({ value, onChange }) {
  const containerRef = useRef(null);
  const listRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchText, setSearchText] = useState(value || "");
  const [isFiltering, setIsFiltering] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setSearchText(value || "");
      setIsFiltering(false);
    }
  }, [value, isOpen]);

  const filteredOptions = isFiltering
    ? STUDENT_FACULTIES.filter((item) =>
      item.toLowerCase().includes(searchText.trim().toLowerCase())
    )
    : STUDENT_FACULTIES;

  useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        const exactMatch = STUDENT_FACULTIES.find(
          (item) => item.toLowerCase() === searchText.trim().toLowerCase()
        );
        if (exactMatch) {
          onChange(exactMatch);
          setSearchText(exactMatch);
        } else {
          setSearchText(value || "");
        }
        setIsFiltering(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [searchText, value, onChange]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector("[data-highlighted='true']");
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, isOpen]);

  function selectOption(option) {
    onChange(option);
    setSearchText(option);
    setIsFiltering(false);
    setIsOpen(false);
  }

  function handleInputChange(e) {
    const next = e.target.value;
    setSearchText(next);
    setIsFiltering(true);
    setIsOpen(true);
    setHighlightedIndex(0);
    if (!next.trim()) {
      onChange("");
    } else {
      const exactMatch = STUDENT_FACULTIES.find(
        (item) => item.toLowerCase() === next.trim().toLowerCase()
      );
      onChange(exactMatch || "");
    }
  }

  function handleKeyDown(e) {
    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setIsOpen(true);
      const selectedIdx = STUDENT_FACULTIES.indexOf(value);
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
      return;
    }

    if (!isOpen) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length ? (prev + 1) % filteredOptions.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length
          ? (prev - 1 + filteredOptions.length) % filteredOptions.length
          : 0
      );
    } else if (e.key === "Enter") {
      if (filteredOptions[highlightedIndex]) {
        e.preventDefault();
        selectOption(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setIsOpen(false);
      setSearchText(value || "");
      setIsFiltering(false);
    }
  }

  return (
    <div className="ua-combobox" ref={containerRef}>
      <div className="ua-combobox-control">
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls="ua-faculty-listbox"
          aria-label="Faculty / School"
          placeholder="Search or select school..."
          value={isOpen ? searchText : value}
          onFocus={() => {
            setIsOpen(true);
            setSearchText(value || "");
            setIsFiltering(false);
            const selectedIdx = STUDENT_FACULTIES.indexOf(value);
            setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
          }}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          required
        />
        {(isOpen ? searchText : value) && (
          <button
            type="button"
            className="ua-combobox-clear"
            aria-label="Clear selection"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              onChange("");
              setSearchText("");
              setIsFiltering(true);
              setIsOpen(true);
              setHighlightedIndex(0);
            }}
          >
            <X size={14} />
          </button>
        )}
        <button
          type="button"
          className={`ua-combobox-toggle ${isOpen ? "open" : ""}`}
          aria-label="Toggle Faculty / School list"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault();
            if (isOpen) {
              setIsOpen(false);
              setSearchText(value || "");
              setIsFiltering(false);
            } else {
              setIsOpen(true);
              setSearchText(value || "");
              setIsFiltering(false);
              const selectedIdx = STUDENT_FACULTIES.indexOf(value);
              setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
            }
          }}
        >
          <ChevronDown size={16} />
        </button>
      </div>

      {isOpen && (
        <ul
          id="ua-faculty-listbox"
          role="listbox"
          className="ua-combobox-menu"
          ref={listRef}
        >
          {filteredOptions.length === 0 ? (
            <li className="ua-combobox-empty">No matching faculty or school</li>
          ) : (
            filteredOptions.map((option, index) => {
              const isSelected = option === value;
              const isHighlighted = index === highlightedIndex;
              return (
                <li
                  key={option}
                  role="option"
                  aria-selected={isSelected}
                  data-highlighted={isHighlighted}
                  className={`ua-combobox-option ${isSelected ? "selected" : ""} ${isHighlighted ? "highlighted" : ""
                    }`}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(option);
                  }}
                >
                  <span>{option}</span>
                  {isSelected && <Check size={15} />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

export default function AuthPage({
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
  const signupDomain = form.role === "lecturer" ? "usm.my" : "student.usm.my";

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
    const { name, value } = e.target;
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      if (
        name === "role" &&
        value === "student" &&
        next.department &&
        !STUDENT_FACULTIES.includes(next.department)
      ) {
        next.department = "";
      }
      return next;
    });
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
    if (
      form.role === "student" &&
      !STUDENT_FACULTIES.includes(form.department.trim())
    ) {
      setError("Please select your Faculty / School from the dropdown list.");
      return;
    }
    const emailParts = email.split("@");
    if (emailParts.length !== 2 || !emailParts[0] || emailParts[1] !== signupDomain) {
      setError(`Use your @${signupDomain} email address to sign up.`);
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

    const newUser = {
      name: form.name.trim(),
      email,
      idNumber: form.idNumber.trim().toUpperCase(),
      role: form.role, // "student" | "lecturer"
      department: form.department.trim(),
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
                      placeholder={form.role === "lecturer" ? "LEC-1042" : "23301234"}
                      value={form.idNumber}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  <div className="ua-field">
                    <label>Faculty / School</label>
                    <FacultySelect
                      value={form.department}
                      onChange={(selected) => {
                        setForm((prev) => ({ ...prev, department: selected }));
                        setError("");
                        setMessage("");
                      }}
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
                  placeholder={
                    mode === "signup" ? `name@${signupDomain}` : "name@usm.my"
                  }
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

      </div>
    </div>
  );
}
