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

// Case-insensitive exact match against the faculty list.
const findFaculty = (text) =>
  STUDENT_FACULTIES.find((item) => item.toLowerCase() === text.trim().toLowerCase());

// Friendly messages for Firebase Auth error codes.
const RESET_REQUEST_ERRORS = {
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/user-not-found": "No account was found with this email address.",
  "auth/too-many-requests": "Too many reset requests. Please wait a moment and try again.",
};
const INVALID_LOGIN_CODES = [
  "auth/invalid-credential",
  "auth/user-not-found",
  "auth/wrong-password",
];
const EXPIRED_RESET_CODES = ["auth/expired-action-code", "auth/invalid-action-code"];
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 128;
const PASSWORD_RULE_MESSAGE = "Use 10 to 128 characters for the password.";
const NEW_PASSWORD_RULE_MESSAGE = "Use 10 to 128 characters for the new password.";

// Searchable faculty dropdown. Only a listed faculty is ever passed to `onChange`;
// partially typed text yields "" so the form cannot submit an unknown value.
function FacultySelect({ value, onChange }) {
  const containerRef = useRef(null);
  const listRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchText, setSearchText] = useState(value || "");
  const [isFiltering, setIsFiltering] = useState(false); // false = show every faculty
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  // Keep the text box in sync with the selected value while the menu is closed.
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

  // Commit an exact match / discard unmatched text when focus moves outside an open combobox.
  useEffect(() => {
    function handleOutsideClick(event) {
      if (!containerRef.current || containerRef.current.contains(event.target)) return;
      // Nothing to commit while closed; calling onChange would also clear the form's error banner.
      if (!isOpen) return;
      setIsOpen(false);
      const exactMatch = findFaculty(searchText);
      if (exactMatch) {
        if (exactMatch !== value) onChange(exactMatch);
        setSearchText(exactMatch);
      } else {
        setSearchText(value || "");
      }
      setIsFiltering(false);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isOpen, searchText, value, onChange]);

  // Keep the highlighted option visible during keyboard navigation.
  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector("[data-highlighted='true']");
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, isOpen]);

  // Opens the full list with the current selection highlighted.
  function openMenu() {
    setIsOpen(true);
    setSearchText(value || "");
    setIsFiltering(false);
    const selectedIdx = STUDENT_FACULTIES.indexOf(value);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }

  // Closes the menu and reverts any unsaved typing.
  function closeMenu() {
    setIsOpen(false);
    setSearchText(value || "");
    setIsFiltering(false);
  }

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
    onChange(findFaculty(next) || "");
  }

  function handleKeyDown(e) {
    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      openMenu();
      return;
    }

    if (!isOpen) return;

    const count = filteredOptions.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (count ? (prev + 1) % count : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => (count ? (prev - 1 + count) % count : 0));
    } else if (e.key === "Enter") {
      if (filteredOptions[highlightedIndex]) {
        e.preventDefault();
        selectOption(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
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
          onFocus={openMenu}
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
              e.preventDefault(); // keep focus in the input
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
            if (isOpen) closeMenu();
            else openMenu();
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

// Login, sign-up, "forgot password" and "reset password" screens in one component.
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

  // When opened from a reset email link, check the code before showing the new-password form.
  useEffect(() => {
    if (!initialResetCode || !onVerifyResetCode) {
      setVerifyingCode(false);
      return;
    }

    let cancelled = false; // ignore results if the code changes or the page unmounts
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
      // Students must pick a listed faculty, so drop any other department when switching role.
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

  // Sends the password-reset email.
  const handleForgot = async (email) => {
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
      setError(
        RESET_REQUEST_ERRORS[resetError.code] ||
        resetError.message ||
        "Unable to send password reset email."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Sets the new password using the emailed reset code, then returns to the login screen.
  const handleReset = async () => {
    if (
      form.newPassword.length < MIN_PASSWORD_LENGTH ||
      form.newPassword.length > MAX_PASSWORD_LENGTH
    ) {
      setError(NEW_PASSWORD_RULE_MESSAGE);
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
      if (EXPIRED_RESET_CODES.includes(confirmError.code)) {
        setError(
          "This password reset link has expired or was already used. Request a new link below."
        );
        setMode("forgot");
        onClearResetCode?.();
      } else if (confirmError.code === "auth/weak-password") {
        setError(NEW_PASSWORD_RULE_MESSAGE);
      } else {
        setError(confirmError.message || "Unable to update password.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (email) => {
    setSubmitting(true);
    try {
      await onLogin({ email, password: form.password });
    } catch (loginError) {
      setError(
        INVALID_LOGIN_CODES.includes(loginError.code)
          ? "Invalid email or password."
          : loginError.message
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (email) => {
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
    // Students must use @student.usm.my and lecturers @usm.my.
    const emailParts = email.split("@");
    if (emailParts.length !== 2 || !emailParts[0] || emailParts[1] !== signupDomain) {
      setError(`Use your @${signupDomain} email address to sign up.`);
      return;
    }
    if (
      form.password.length < MIN_PASSWORD_LENGTH ||
      form.password.length > MAX_PASSWORD_LENGTH
    ) {
      setError(PASSWORD_RULE_MESSAGE);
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

  // One form serves every mode; dispatch to the matching handler.
  const handleSubmit = async (e) => {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();

    if (mode === "forgot") return handleForgot(email);
    if (mode === "reset") return handleReset();
    if (mode === "login") return handleLogin(email);
    return handleSignup(email);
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

        {/* authError (from the parent) is hidden on the password-recovery screens. */}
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
                  placeholder={mode === "signup" ? "10–128 characters" : "••••••••"}
                  maxLength={mode === "signup" ? MAX_PASSWORD_LENGTH : undefined}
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
                  maxLength={MAX_PASSWORD_LENGTH}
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
                    placeholder="10–128 characters"
                    maxLength={MAX_PASSWORD_LENGTH}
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
                    maxLength={MAX_PASSWORD_LENGTH}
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
