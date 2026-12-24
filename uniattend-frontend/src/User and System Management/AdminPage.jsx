import { useEffect, useState } from "react";
import { BookOpen, CalendarDays, GraduationCap, LogOut, Presentation, RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "./api";
import AdminMain from "./AdminMain";
import AdminCourse from "./AdminCourse";
import AdminClass from "./AdminClass";
import AdminEnrollment from "./AdminEnrollment";
import "./AdminPage.css";
import AdminFaceProfiles from "./AdminFaceProfiles";

const pages = ["Overview", "Accounts", "Courses", "Classes", "Enrollments", "Facial Profiles"];

const metrics = [
    { key: "students", label: "Student profiles", Icon: GraduationCap },
    { key: "lecturers", label: "Lecturer profiles", Icon: Presentation },
    { key: "courses", label: "Courses", Icon: BookOpen },
    { key: "sessions", label: "Class sessions", Icon: CalendarDays },
];
const number = new Intl.NumberFormat("en-MY");

export default function AdminPage({ user, theme, clock, appearance, busy, onLogout, notice }) {
    const [page, setPage] = useState("Overview");
    const [management, setManagement] = useState(null);
    const [faceProfiles, setFaceProfiles] = useState([]);
    const [saving, setSaving] = useState(false);
    const [request, setRequest] = useState(0); // bumped to re-fetch the current page
    const [summary, setSummary] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const [toastLeaving, setToastLeaving] = useState(false);
    const overview = page === "Overview";

    // Load the overview counts or the management data for the current page.
    // `active` drops responses that arrive after the page changed or the component unmounted.
    // Load data for the current administrator page
    useEffect(() => {

        let active = true;

        const isOverview = page === "Overview";

        const isFaceProfiles = page === "Facial Profiles";

        const endpoint = isOverview

            ? "admin/overview"

            : isFaceProfiles

                ? "admin/face-profiles"

                : "admin/manage";


        api(endpoint).then(data => {

            if (!active) return;

            if (isOverview) {

                setSummary(data);

            } else if (isFaceProfiles) {

                if (
                    data.ok !== true ||
                    !Array.isArray(data.students)
                ) {

                    throw new Error(
                        "Invalid facial registration status response."
                    );
                }

                setFaceProfiles(data.students);

            } else {

                setManagement(data);
            }

        }).catch(failure => {

            if (active) {

                setError(failure.message);
            }

        }).finally(() => {

            if (active) {

                setLoading(false);
            }
        });


        return () => {

            active = false;
        };

    }, [page, request]);

    // Begin the wipe animation just before the five-second toast is removed.
    useEffect(() => {
        if (!toast) return undefined;
        const leaveTimer = window.setTimeout(() => setToastLeaving(true), 4650);
        const clearTimer = window.setTimeout(() => setToast(null), 5000);
        return () => {
            window.clearTimeout(leaveTimer);
            window.clearTimeout(clearTimer);
        };
    }, [toast]);

    function refresh() {
        setLoading(true);
        setError("");
        setRequest((value) => value + 1);
    }

    // Shared save handler passed to the child pages. Returns true on success so forms can reset.
    // `success` is a toast message, or a function that builds one from the API result.
    async function save(action, data, success) {
        setSaving(true);
        setError("");
        try {
            const result = await api("admin/" + action, data);
            setToast({
                id: `${Date.now()}-${Math.random()}`,
                text: typeof success === "function" ? success(result) : success,
            });
            setToastLeaving(false);
            refresh();
            return true;
        } catch (failure) {
            setError(failure.message);
            return false;
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="app-shell menu-collapsed" data-theme={theme}>
            <aside>
                <div className="sidebar-heading">
                    <div className="brand" aria-label="UniAttend"><ShieldCheck /></div>
                </div>
            </aside>
            <main className="workspace uni-admin">
                <header>
                    <h1>Admin {page.toLowerCase()}</h1>
                    <div className="header-actions">
                        {clock}
                        {appearance}
                        <button type="button" className="secondary logout-button" onClick={onLogout} disabled={busy}>
                            <LogOut size={16} aria-hidden="true" /> Sign out
                        </button>
                    </div>
                </header>
                {notice}
                <nav className="admin-tabs" aria-label="Admin pages">
                    {pages.map((item) => (
                        <button key={item} type="button" className={page === item ? "" : "secondary"}
                                aria-current={page === item ? "page" : undefined} disabled={saving}
                                onClick={() => {
                                    if (item === page) return;
                                    setPage(item);
                                    setError("");
                                    setLoading(true);
                                }}>{item}</button>
                    ))}
                </nav>
                {error && <p role="alert" className="notice">{error}</p>}
                {toast && <div key={toast.id} role="status" className={`admin-toast${toastLeaving ? " is-leaving" : ""}`}>{toast.text}</div>}
                {!overview && loading && <p role="status">Loading…</p>}
                {!overview &&
                    page !== "Facial Profiles" &&
                    !loading &&
                    management && (
                    <>
                        {page === "Accounts" && <AdminMain accounts={management.accounts} userId={user.id} busy={saving} save={save} />}
                        {page === "Courses" && <AdminCourse {...management} busy={saving} save={save} />}
                        {page === "Classes" && <AdminClass {...management} busy={saving} save={save} />}
                        {page === "Enrollments" && <AdminEnrollment {...management} busy={saving} save={save} />}
                    </>
                )}
                {page === "Facial Profiles" &&
                    !loading &&
                    !error && (

                        <AdminFaceProfiles

                            students={faceProfiles}

                            onRefresh={refresh}

                            busy={saving}

                            save={save}

                        />

                )}
                {overview && <>
                    <section className="overview-welcome">
                        <div className="overview-welcome-content">
                            <h2>Welcome, {user.name}</h2>
                            <p>View the student and lecturer profiles, courses, and class sessions recorded in UniAttend.</p>
                        </div>
                        <div className="overview-illustration" aria-hidden="true">
                            <ShieldCheck size={110} color="#b5e8ff" strokeWidth={1} />
                        </div>
                    </section>
                    <section aria-labelledby="admin-summary">
                        <div className="section-heading">
                            <h2 id="admin-summary">System summary</h2>
                            <button type="button" className="secondary" onClick={refresh} disabled={loading}>
                                <RefreshCw size={16} aria-hidden="true" /> Refresh
                            </button>
                        </div>
                        {loading && <p role="status">Loading summary…</p>}
                        {summary && !error && (
                            <div className="course-grid">
                                {metrics.map(({ key, label, Icon }, index) => (
                                    <article className={`panel course-card accent-${index}`} key={key}>
                                        <span className="course-icon"><Icon size={20} aria-hidden="true" /></span>
                                        <h3>{label}</h3>
                                        <strong>{number.format(summary[key])}</strong>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>
                </>}
            </main>
        </div>
    );
}
