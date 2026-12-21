import { useState } from "react";
import { UserRound, ShieldCheck } from "lucide-react";
import FaceRegistration from "../AI Facial Recognition Attendance/FaceRegistration.jsx";

const emptyPasswords = { current: "", next: "", confirm: "" };
const errorStatus = (text) => ({ type: "error", text });
const successStatus = (text) => ({ type: "success", text });

// Renders an inline success/error banner (or nothing when there is no message).
function status(message) {
    return message && (
        <div role={message.type === "error" ? "alert" : "status"} className={`ua-alert ua-alert-${message.type}`}>
            {message.text}
        </div>
    );
}

export default function AccountSettings({ currentUser, onUpdateProfile, onChangePassword }) {
    const student = currentUser.role === "student";
    const [profile, setProfile] = useState({
        name: currentUser.name || "",
        email: currentUser.email || "",
        department: currentUser.department || "",
    });
    const [emailPassword, setEmailPassword] = useState("");
    const [passwords, setPasswords] = useState(emptyPasswords);
    const [profileStatus, setProfileStatus] = useState(null);
    const [passwordStatus, setPasswordStatus] = useState(null);
    const [saving, setSaving] = useState(false);
    const [changing, setChanging] = useState(false);

    // Students can only edit their name; email and department are locked for them.
    // Changing a lecturer's email requires re-entering the current password.
    const emailChanged = !student && profile.email.trim().toLowerCase() !== (currentUser.email || "").toLowerCase();
    const dirty = profile.name.trim() !== (currentUser.name || "")
        || emailChanged
        || (!student && profile.department.trim() !== (currentUser.department || ""));
    const initials = (currentUser.name || "User").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

    async function handleProfileSave(e) {
        e.preventDefault();
        if (saving) return;
        setProfileStatus(null);
        if (!profile.name.trim() || (!student && !profile.email.trim())) {
            setProfileStatus(errorStatus("Enter a valid display name and email."));
            return;
        }
        setSaving(true);
        try {
            const result = await onUpdateProfile({
                name: profile.name.trim(),
                email: student ? currentUser.email : profile.email.trim().toLowerCase(),
                department: student ? currentUser.department : profile.department.trim(),
            }, emailPassword);
            setProfileStatus(result.error
                ? errorStatus(result.error)
                : successStatus(result.message || "Profile updated successfully."));
            if (!result.error) setEmailPassword("");
        } catch (error) {
            setProfileStatus(errorStatus(error.message));
        } finally {
            setSaving(false);
        }
    }

    async function handlePasswordSave(e) {
        e.preventDefault();
        if (changing) return;
        setPasswordStatus(null);
        if (passwords.next.length < 10 || passwords.next.length > 128) {
            setPasswordStatus(errorStatus("Use 10 to 128 characters for the new password."));
            return;
        }
        if (passwords.next !== passwords.confirm) {
            setPasswordStatus(errorStatus("New passwords do not match."));
            return;
        }
        setChanging(true);
        try {
            const result = await onChangePassword(passwords.current, passwords.next);
            setPasswordStatus(result.error ? errorStatus(result.error) : successStatus("Password changed successfully."));
            if (!result.error) setPasswords(emptyPasswords);
        } catch (error) {
            setPasswordStatus(errorStatus(error.message));
        } finally {
            setChanging(false);
        }
    }

    const roleLabel = currentUser.role === "admin" ? "Administrator" : student ? "Student" : "Lecturer";

    return (
        <div className="ua-page ua-settings-redesign">
            <p className="ua-muted ua-settings-intro">Manage your personal information and password.</p>
            <section className="ua-card ua-identity-card" aria-label="Account summary">
                <div className="ua-identity-avatar">{initials}</div>
                <div className="ua-identity-main">
                    <h2>{currentUser.name}</h2>
                    <p>{roleLabel}{currentUser.department ? ` · ${currentUser.department}` : ""}</p>
                    <span className="ua-university-name">Universiti Sains Malaysia</span>
                </div>
            </section>
            <div className="ua-settings-grid">
                <section className="ua-card">
                    <div className="ua-settings-heading">
                        <div className="ua-settings-icon"><UserRound size={21} /></div>
                        <div><h3>Personal information</h3><p className="ua-muted">Your account and academic details.</p></div>
                    </div>
                    <form onSubmit={handleProfileSave} className="ua-form">
                        <div className="ua-field">
                            <label htmlFor="profile-name">Display name</label>
                            <input id="profile-name" value={profile.name} maxLength={120} autoComplete="name" required
                                   onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
                        </div>
                        <div className="ua-field">
                            <label htmlFor="profile-id">{student ? "Matric number" : "Staff ID"}</label>
                            <input id="profile-id" value={currentUser.idNumber || ""} readOnly />
                        </div>
                        <div className="ua-field">
                            <label htmlFor="profile-email">Email address</label>
                            <input id="profile-email" type="email" value={student ? currentUser.email || "" : profile.email}
                                   readOnly={student} required
                                   onChange={(e) => { if (!student) setProfile({ ...profile, email: e.target.value }); }} />
                        </div>
                        <div className="ua-field">
                            <label htmlFor="profile-department">Faculty / School</label>
                            <input id="profile-department" value={student ? currentUser.department || "" : profile.department}
                                   maxLength={120} readOnly={student}
                                   onChange={(e) => { if (!student) setProfile({ ...profile, department: e.target.value }); }} />
                        </div>
                        {emailChanged && (
                            <div className="ua-field">
                                <label htmlFor="email-password">Current password</label>
                                <input id="email-password" type="password" autoComplete="current-password"
                                       value={emailPassword} onChange={(e) => setEmailPassword(e.target.value)} required />
                            </div>
                        )}
                        {status(profileStatus)}
                        <div className="ua-settings-actions">
                            <button type="submit" className="ua-btn ua-btn-primary" disabled={!dirty || saving}>
                                {saving ? "Saving…" : "Save changes"}
                            </button>
                        </div>
                    </form>
                </section>
                <section className="ua-card">
                    <div className="ua-settings-heading">
                        <div className="ua-settings-icon"><ShieldCheck size={21} /></div>
                        <div><h3>Password &amp; security</h3><p className="ua-muted">Keep your account secure.</p></div>
                    </div>
                    <form onSubmit={handlePasswordSave} className="ua-form">
                        <div className="ua-field">
                            <label htmlFor="current-password">Current password</label>
                            <input id="current-password" type="password" placeholder="Enter current password"
                                   autoComplete="current-password" value={passwords.current} required
                                   onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} />
                        </div>
                        <div className="ua-field">
                            <label htmlFor="new-password">New password</label>
                            <input id="new-password" type="password" placeholder="Enter new password"
                                   autoComplete="new-password" minLength={10} maxLength={128} value={passwords.next} required
                                   onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} />
                        </div>
                        <div className="ua-field">
                            <label htmlFor="confirm-password">Confirm new password</label>
                            <input id="confirm-password" type="password" placeholder="Re-enter new password"
                                   autoComplete="new-password" value={passwords.confirm} required
                                   onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })} />
                        </div>
                        <div className="ua-password-note"><ShieldCheck size={16} /><span>Your new password must contain 10–128 characters.</span></div>
                        {status(passwordStatus)}
                        <div className="ua-settings-actions">
                            <button type="submit" className="ua-btn ua-btn-primary" disabled={changing}>
                                {changing ? "Updating…" : "Update password"}
                            </button>
                        </div>
                    </form>
                </section>
            </div>

            {student && <FaceRegistration />}

        </div>
    );
}
