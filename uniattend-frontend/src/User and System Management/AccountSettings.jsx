import { useState } from "react";

export default function AccountSettings({
  currentUser,
  theme,
  onThemeChange,
  onUpdateProfile,
  onChangePassword,
  onLogout,
}) {
  const [profile, setProfile] = useState({
    name: currentUser.name || "",
    email: currentUser.email || "",
    department: currentUser.department || "",
  });

  const [emailPassword, setEmailPassword] = useState("");

  const emailChanged = profile.email.trim().toLowerCase() !== (currentUser.email || "").toLowerCase();

  const [passwords, setPasswords] = useState({
    current: "",
    next: "",
    confirm: "",
  });

  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!profile.name.trim() || !profile.email.trim()) {
      setStatusMsg({ type: "error", text: "Name and email cannot be empty." });
      return;
    }
    const result = await onUpdateProfile({
      ...currentUser,
      name: profile.name.trim(),
      email: profile.email.trim().toLowerCase(),
      department: profile.department.trim(),
    }, emailPassword);
    if (result.error) {
      setStatusMsg({ type: "error", text: result.error });
      return;
    }
    setEmailPassword("");
    setStatusMsg({ type: "success", text: result.message || "Profile updated successfully." });
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (passwords.next.length < 10 || passwords.next.length > 128) {
      setStatusMsg({ type: "error", text: "Use 10 to 128 characters for the new password." });
      return;
    }
    if (passwords.next !== passwords.confirm) {
      setStatusMsg({ type: "error", text: "New passwords do not match." });
      return;
    }
    const result = await onChangePassword(
      passwords.current,
      passwords.next
    );
    if (result.error) {
      setStatusMsg({ type: "error", text: result.error });
      return;
    }
    setPasswords({ current: "", next: "", confirm: "" });
    setStatusMsg({ type: "success", text: "Password changed successfully." });
  };

  return (
    <div className="ua-page">
      <div className="ua-page-header">
        <div>
          <h2>Account Settings</h2>
          <p className="ua-muted">Manage your appearance preferences, profile, and security.</p>
        </div>
        <button type="button" className="ua-btn ua-btn-danger" onClick={onLogout}>
          Sign Out
        </button>
      </div>

      {statusMsg.text && (
        <div className={`ua-alert ua-alert-${statusMsg.type}`}>{statusMsg.text}</div>
      )}

      <div className="ua-settings-grid">
        {/* Appearance / Theme Card */}
        <section className="ua-card">
          <h3>Appearance</h3>
          <p className="ua-muted">Choose how UniAttend looks on this device.</p>

          <div className="ua-theme-options">
            {[
              { id: "light", label: "Light Mode", desc: "Bright surfaces with high contrast" },
              { id: "dark", label: "Dark Mode", desc: "Low-glare dark surfaces for night use" },
              { id: "system", label: "System Default", desc: "Follows your OS appearance setting" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`ua-theme-card ${theme === opt.id ? "selected" : ""}`}
                onClick={() => onThemeChange(opt.id)}
              >
                <div className={`ua-theme-preview ua-preview-${opt.id}`} />
                <strong>{opt.label}</strong>
                <span className="ua-muted">{opt.desc}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Profile Information */}
        <section className="ua-card">
          <h3>Profile Information</h3>
          <form onSubmit={handleProfileSave} className="ua-form">
            <div className="ua-form-row">
              <div className="ua-field">
                <label>ID Number</label>
                <input type="text" value={currentUser.idNumber || ""} disabled />
              </div>
              <div className="ua-field">
                <label>Role</label>
                <input
                  type="text"
                  value={currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)}
                  disabled
                />
              </div>
            </div>

            <div className="ua-field">
              <label>Full Name</label>
              <input
                type="text"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                required
              />
            </div>

            <div className="ua-field">
              <label>Email</label>
              <input
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                required
              />
            </div>

            <div className="ua-field">
              <label>Faculty / Department</label>
              <input
                type="text"
                value={profile.department}
                onChange={(e) => setProfile({ ...profile, department: e.target.value })}
              />
            </div>

            {emailChanged && (
              <div className="ua-field">
                <label htmlFor="verify-email-password">Current password to change email</label>
                <input
                  id="verify-email-password"
                  type="password"
                  autoComplete="current-password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  required
                />
              </div>
            )}

            <button type="submit" className="ua-btn ua-btn-primary">
              Save Profile
            </button>
          </form>
        </section>

        {/* Password Change */}
        <section className="ua-card">
          <h3>Change Password</h3>
          <form onSubmit={handlePasswordSave} className="ua-form">
            <div className="ua-field">
              <label>Current Password</label>
              <input
                type="password"
                value={passwords.current}
                onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
                required
              />
            </div>
            <div className="ua-field">
              <label>New Password</label>
              <input
                type="password"
                value={passwords.next}
                onChange={(e) => setPasswords({ ...passwords, next: e.target.value })}
                required
              />
            </div>
            <div className="ua-field">
              <label>Confirm New Password</label>
              <input
                type="password"
                value={passwords.confirm}
                onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                required
              />
            </div>
            <button type="submit" className="ua-btn ua-btn-primary">
              Update Password
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
