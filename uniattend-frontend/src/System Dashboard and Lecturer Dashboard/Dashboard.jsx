import ClassChangeRequests from "../Location Verification and Attendance Session Management/ClassChangeRequests";
import { useEffect, useRef, useState } from "react";
import {
    GraduationCap,
    LayoutDashboard,
    CalendarDays,
    ClipboardCheck,
    Megaphone,
    BarChart3,
    LogOut,
    Settings,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Clock,
    Sun,
    Moon,
    Monitor,
    RefreshCw,
} from "lucide-react";
import "./Connected.css";
import { Badge, Field } from "../User and System Management/FormElements";
import { SessionForm } from "../Location Verification and Attendance Session Management/SessionManagement";
import {
    api,
    FACE_ENROLLMENT_CONSENT_VERSION
} from "../User and System Management/api";
import { formatCampusDate, formatCampusTime, when } from "../User and System Management/campusTime";
import Timetable from "./Timetable";
import AdminPage from "../User and System Management/AdminPage";
import AttendancePage from "../Location Verification and Attendance Session Management/AttendancePage";
import { useAttendanceDeadline } from "../Location Verification and Attendance Session Management/useAttendanceDeadline";
import AttendanceReport from "../Location Verification and Attendance Session Management/AttendanceReport";
import { enableNotifications, listenForNotifications, notificationsAvailable } from "./notifications";
import { AccountView, SignInView, hasResetCode, usePortalTheme } from "../User and System Management/AccountViews";
import FaceEnrollmentPrompt from "../AI Facial Recognition Attendance/FaceEnrollmentPrompt.jsx";

const FACE_ENROLLMENT_SESSION_KEY =
    "uniattend-pending-face-enrollment";

function CampusClock() {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    return (
        <time className="campus-clock" dateTime={now.toISOString()} title="Malaysia Time (UTC+8)">
            <Clock size={18} aria-hidden="true" />
            <span><strong>{formatCampusTime(now)} <abbr title="Malaysia Time">MYT</abbr></strong>
        <small>{formatCampusDate(now)}</small>
      </span>
        </time>
    );
}

export default function Dashboard() {
    const [data, setData] = useState(null),
        [loading, setLoading] = useState(true),
        [page, setPage] = useState("Overview"),
        [menuCollapsed, setMenuCollapsed] = useState(false),
        [course, setCourse] = useState(""),
        [selected, setSelected] = useState(null),
        [edit, setEdit] = useState(null),
        [notice, setNotice] = useState(null),
        [busy, setBusy] = useState(false),
        [announcement, setAnnouncement] = useState(null);

    const [faceEnrollmentUid, setFaceEnrollmentUid] =

        useState(() => {

            try {

                return sessionStorage.getItem(
                    FACE_ENROLLMENT_SESSION_KEY
                );

            } catch {

                return null;
            }

        });


    const developmentFaceEnrollmentEnabled =

        import.meta.env.DEV &&

        import.meta.env.VITE_FACE_LIVE_TEST_MODE === "true" &&

        import.meta.env.VITE_FACE_STORAGE_TEST_MODE === "true";

    const { theme, changeTheme, resolvedTheme } = usePortalTheme();
    const ThemeIcon = theme === "system" ? Monitor : theme === "dark" ? Moon : Sun;
    const inFlight = useRef(false);
    const sessionVersion = useRef(0);

    // Remember or clear pending facial enrollment
    function updateFaceEnrollment(uid) {

        const pendingUid =
            typeof uid === "string" && uid.length > 0

                ? uid

                : null;


        setFaceEnrollmentUid(pendingUid);


        try {

            if (pendingUid) {

                sessionStorage.setItem(

                    FACE_ENROLLMENT_SESSION_KEY,

                    pendingUid

                );

            } else {

                sessionStorage.removeItem(
                    FACE_ENROLLMENT_SESSION_KEY
                );
            }

        } catch {

            // React state remains available if storage is disabled
        }
    }

    async function refresh() {
        const version = sessionVersion.current;
        try {
            const d = await api("state");
            if (version === sessionVersion.current) setData(d);
            return d;
        } catch (e) {
            if (version !== sessionVersion.current) return;
            if (e.status === 401) setData(null);
            else throw e;
        } finally {
            setLoading(false);
        }
    }
    async function run(fn) {
        if (inFlight.current) return;
        inFlight.current = true;
        setBusy(true);
        setNotice(null);
        try {
            await fn();
        } catch (e) {
            setNotice(e.message);
        } finally {
            setBusy(false);
            inFlight.current = false;
        }
    }
    useEffect(() => {
        refresh().catch((e) => setNotice(e.message));
        const t = setInterval(
            () =>
                refresh().catch((e) => setNotice(e.message),
                ),
            15000,
        );
        return () => clearInterval(t);
    }, []);
    useAttendanceDeadline(data, refresh);
    const studentId = data?.user.role === "student" ? data.user.id : null;
    useEffect(() => {
        if (!studentId || !notificationsAvailable) return;
        let active = true;
        let unsubscribe;
        listenForNotifications(() => refresh().catch(() => {})).then((stop) => {
            if (active) unsubscribe = stop;
            else stop?.();
        }).catch(() => {});
        return () => {
            active = false;
            unsubscribe?.();
        };
    }, [studentId]);
    const teacher = data?.user.role === "lecturer",
        courses = data?.courses || [],
        sessions = (data?.sessions || []).filter(
            (s) => page === "Overview" || !course || s.course === course,
        ),
        chosen = data?.sessions.find((s) => s.id === selected);
    const navigate = (p) => {
        setPage(p);
        setSelected(null);
    };
    const courseClick = (code) => {
        setCourse(code);
        navigate("Attendance");
    };
    function forgetSession(sessionId) {
        sessionVersion.current += 1;
        setSelected((id) => id === sessionId ? null : id);
        setData((current) => current && ({
            ...current,
            sessions: current.sessions.filter((item) => item.id !== sessionId),
        }));
    }
    const banner = notice && (
        <div role="alert" className="notice">
            {notice}
            <button className="plain" onClick={() => setNotice(null)}>
                Dismiss
            </button>
        </div>
    );
    if (loading)
        return (
            <main className="login">
                <h1>Loading UniAttend…</h1>
                {banner}
            </main>
        );
    if (!data || hasResetCode())
        return (

            <SignInView

                authError={notice}

                onAuthenticated={async (
                    { newStudentUid = null } = {}
                ) => {

                    setNotice(null);

                    setCourse("");

                    setSelected(null);

                    setPage("Overview");


                    let pendingEnrollmentUid = null;


                    if (newStudentUid) {

                        try {

                            const status = await api("face/status");


                            const available =

                                (

                                    status.enrollmentEnabled === true &&

                                    status.enrollmentConsentVersion ===
                                        FACE_ENROLLMENT_CONSENT_VERSION

                                )

                                ||

                                (

                                    status.enrollmentEnabled === false &&

                                    developmentFaceEnrollmentEnabled

                                );


                            if (available && status.registered === false) {

                                pendingEnrollmentUid = newStudentUid;

                            }

                        } catch {

                            // Facial enrollment must not prevent successful sign-up.
                            // The student can register later through Account Settings.

                        }
                    }


                    updateFaceEnrollment(pendingEnrollmentUid);


                    await refresh();

                }}

            />
        );
    // Display optional facial enrollment after student sign-up
    if (
        faceEnrollmentUid &&
        data.user.role === "student" &&
        data.user.id === faceEnrollmentUid
    ) {

        return (

            <div data-theme={resolvedTheme}>

                <FaceEnrollmentPrompt

                    key={data.user.id}

                    onContinue={() => {

                        // Complete or skip facial enrollment
                        updateFaceEnrollment(null);

                        setPage("Overview");

                        setSelected(null);

                    }}

                />

            </div>

        );
    }

    async function logout() {
        await run(async () => {
            await api("logout");
            sessionVersion.current += 1;
            updateFaceEnrollment(null);
            setData(null);
            setEdit(null);
            setAnnouncement(null);
        });
    }
    const appearance = (
        <label className="portal-theme-control" title="Appearance">
            <ThemeIcon size={17} aria-hidden="true" />
            <select aria-label="Appearance" value={theme} onChange={(e) => changeTheme(e.target.value)}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
            </select>
        </label>
    );
    if (data.user.role === "admin") {
        return (
            <AdminPage
                key={data.user.id}
                user={data.user}
                theme={resolvedTheme}
                clock={<CampusClock />}
                appearance={appearance}
                busy={busy}
                onLogout={logout}
                notice={banner}
            />
        );
    }
    const nav = [
        ["Overview", LayoutDashboard],
        ["Timetable", CalendarDays],
        ["Attendance", ClipboardCheck],
        ["Announcements", Megaphone],
        ...(teacher ? [["Class Requests", CalendarDays], ["Reports", BarChart3]] : []),
        ["Account", Settings],
    ];
    return (
        <div className={menuCollapsed ? "app-shell menu-collapsed" : "app-shell"} data-theme={resolvedTheme}>
            <aside>
                <div className="sidebar-heading">
                    <div className="brand" aria-label="UniAttend">
                        <GraduationCap /> <span>UniAttend</span>
                    </div>
                    <button type="button" className="secondary menu-toggle"
                            aria-expanded={!menuCollapsed} aria-controls="portal-menu"
                            aria-label={menuCollapsed ? "Expand menu" : "Collapse menu"}
                            onClick={() => setMenuCollapsed((collapsed) => !collapsed)}>
                        {menuCollapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
                    </button>
                </div>
                <small className="portal-label">
                    {teacher ? "LECTURER" : "STUDENT"} PORTAL
                </small>
                <nav id="portal-menu" aria-label="Portal menu">
                    {nav.map(([p, Icon]) => (
                        <button
                            key={p}
                            className={page === p ? "active" : ""}
                            aria-label={p}
                            title={menuCollapsed ? p : undefined}
                            onClick={() => navigate(p)}
                        >
                            <Icon size={19} />
                            <span className="menu-label">{p}</span>
                            {p === "Announcements" &&
                                data.announcements.some((a) => !a.is_read) && (
                                    <span className="dot" />
                                )}
                        </button>
                    ))}
                </nav>
                <div className="sidebar-bottom">
                    <div className="avatar">
                        {data.user.name
                            .split(" ")
                            .map((x) => x[0])
                            .slice(0, 2)
                            .join("")}
                    </div>
                    <strong>{data.user.name}</strong>
                    <small>{data.user.email}</small>
                </div>
            </aside>
            <main className="workspace">
                <header>
                    <div>
                        <h1>{page}</h1>
                    </div>
                    <div className="header-actions">
                        <CampusClock />
                        {appearance}
                        {["Overview", "Timetable", "Attendance"].includes(page) && (
                            <button type="button" className="secondary" disabled={busy}
                                    onClick={() => run(refresh)}>
                                <RefreshCw size={16} aria-hidden="true" /> Refresh
                            </button>
                        )}
                        <button
                            type="button"
                            className="secondary logout-button"
                            disabled={busy}
                            onClick={logout}
                        >
                            <LogOut size={16} aria-hidden="true" /> <span>Sign out</span>
                        </button>
                    </div>
                </header>
                {!edit && banner}
                {busy && (
                    <div className="busy" role="status">
                        Saving / checking…
                    </div>
                )}
                {page !== "Account" && page !== "Timetable" && page !== "Reports" && page !== "Class Requests" &&
                    page !== "Overview" && (
                        <div className="toolbar">
                            <Field label="Course">
                                <select
                                    value={course}
                                    onChange={(e) => {
                                        setCourse(e.target.value);
                                        setSelected(null);
                                    }}
                                >
                                    <option value="">
                                        All {teacher ? "teaching" : "registered"} courses
                                    </option>
                                    {courses.map((c) => (
                                        <option key={c.code} value={c.code}>
                                            {c.code} · {c.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <button className="secondary" onClick={() => run(refresh)}>
                                Refresh
                            </button>
                            {teacher && page === "Attendance" && (
                                <button type="button" className="schedule-class" onClick={() => setEdit({})}>
                                    + Schedule class
                                </button>
                            )}
                        </div>
                    )}
                {page === "Overview" && (
                    <>
                        <section className="overview-welcome">
                            <div className="overview-welcome-content">
                                <h2>Welcome back, {data.user.name}!</h2>
                                <p>{teacher ? "Manage your teaching schedule, monitor attendance and keep your students informed." : "Check your class schedule, attendance and latest announcements."}</p>
                                <button type="button" className="overview-welcome-button" onClick={() => navigate("Timetable")}>
                                    <CalendarDays size={17} /> View timetable <ChevronRight size={17} />
                                </button>
                            </div>
                            <div className="overview-illustration" aria-hidden="true">
                                <svg viewBox="0 0 320 240" xmlns="http://www.w3.org/2000/svg" fill="none">
                                    <defs><linearGradient id="calendar-cover" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#DED3FF" /><stop offset="1" stopColor="#AE9AF5" /></linearGradient></defs>
                                    <circle cx="169" cy="117" r="108" fill="white" opacity=".06" />
                                    <circle cx="169" cy="117" r="80" fill="white" opacity=".06" />
                                    <ellipse cx="169" cy="215" rx="125" ry="12" fill="#30216C" opacity=".25" />
                                    <rect x="55" y="187" width="191" height="21" rx="5" fill="#D8CAFF" />
                                    <rect x="65" y="191" width="181" height="13" rx="3" fill="#F7F3FF" />
                                    <rect x="73" y="166" width="171" height="21" rx="5" fill="#7CD1B3" />
                                    <rect x="84" y="170" width="160" height="13" rx="3" fill="#E8FFF5" />
                                    <rect x="88" y="58" width="166" height="119" rx="13" fill="#3C2B87" opacity=".35" transform="rotate(6 88 58)" />
                                    <rect x="75" y="49" width="171" height="123" rx="12" fill="#FFFFFF" />
                                    <path d="M87 49H234Q246 49 246 61V82H75V61Q75 49 87 49Z" fill="url(#calendar-cover)" />
                                    <rect x="105" y="38" width="10" height="25" rx="5" fill="#423280" />
                                    <rect x="206" y="38" width="10" height="25" rx="5" fill="#423280" />
                                    {Array.from({ length: 15 }, (_, index) => <rect key={index} x={90 + (index % 5) * 29} y={94 + Math.floor(index / 5) * 22} width="19" height="13" rx="4" fill={index === 7 ? "#947CE2" : "#ECE7F9"} />)}
                                    <path d="M15 42L60 20L105 42L60 64L15 42Z" fill="#DDD0FF" />
                                    <path d="M35 55V73Q60 91 85 73V55L60 67L35 55Z" fill="#B39CF0" />
                                    <path d="M99 44V81" stroke="#F6D18D" strokeWidth="4" strokeLinecap="round" />
                                    <circle cx="99" cy="83" r="5" fill="#F6D18D" />
                                    <circle cx="249" cy="150" r="31" fill="#A4E7CF" stroke="#FFFFFF" strokeWidth="4" />
                                    <path d="M235 150L245 160L264 139" stroke="#338A6D" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
                                    <path d="M264 25V43M255 34H273" stroke="#F7D38D" strokeWidth="4" strokeLinecap="round" />
                                    <path d="M289 83V97M282 90H296" stroke="#E6DBFF" strokeWidth="3" strokeLinecap="round" />
                                    <circle cx="33" cy="123" r="5" fill="#D7C9FF" />
                                    <circle cx="279" cy="199" r="4" fill="#D7C9FF" />
                                </svg>
                            </div>
                        </section>
                        <div className="section-heading">
                            <div><h2>{teacher ? "Teaching courses" : "My courses"}</h2><small>{teacher ? "Manage your assigned courses" : "View your registered courses and attendance"}</small></div>
                        </div>
                        <div className="course-grid">
                            {courses.map((c, i) => (
                                <button
                                    className={"course-card accent-" + (i % 4)}
                                    key={c.code}
                                    onClick={() => courseClick(c.code)}
                                >
                    <span className="course-icon">
                      <GraduationCap />
                    </span>
                                    <Badge>{c.code}</Badge>
                                    <h2>{c.name}</h2>
                                    <p>{c.lecturer}</p>
                                    <small>{c.description}</small>
                                    <div className="course-link">
                                        View course attendance <ChevronRight size={17} />
                                    </div>
                                </button>
                            ))}
                        </div>
                        {!courses.length && <section className="panel"><p>No courses have been assigned to your account yet.</p></section>}
                        <div className="overview-panels">
                            <section className="panel">
                                <div className="overview-panel-heading"><h2>Upcoming classes</h2><button type="button" className="plain" onClick={() => navigate("Timetable")}>View timetable <ChevronRight size={15} /></button></div>
                                {sessions
                                    .filter((s) => !s.ended)
                                    .sort((a, b) =>
                                        (a.date + a.start).localeCompare(b.date + b.start),
                                    )
                                    .slice(0, 4)
                                    .map((s) => (
                                        <button
                                            className="session-row"
                                            key={s.id}
                                            onClick={() => {
                                                setCourse(s.course);
                                                setSelected(s.id);
                                                setPage("Attendance");
                                            }}
                                        >
                                            <div>
                                                <strong>
                                                    {s.course} · {s.room}
                                                </strong>
                                                <small>{when(s)}</small>
                                            </div>
                                            <Badge>{s.active ? "Open" : "Upcoming"}</Badge>
                                        </button>
                                    ))}
                                {!sessions.some((s) => !s.ended) && (
                                    <p>No upcoming classes scheduled.</p>
                                )}
                            </section>
                            <section className="panel">
                                <div className="overview-panel-heading"><h2>Latest announcements</h2><button type="button" className="plain" onClick={() => navigate("Announcements")}>View all <ChevronRight size={15} /></button></div>
                                {!data.announcements.length && <p>No announcements yet.</p>}
                                {data.announcements
                                    .slice(0, 3)
                                    .map((a) => (
                                        <article key={a.id}>
                                            <Badge>{a.course}</Badge>
                                            <h3>{a.title}</h3>
                                            <p className="prewrap">{a.body}</p>
                                        </article>
                                    ))}
                            </section>
                        </div>
                    </>
                )}
                {page === "Timetable" && (
                    <Timetable
                        courses={courses}
                        sessions={data.sessions}
                        cancelledSessions={data.cancelledSessions}
                        onSchedule={teacher ? () => setEdit({}) : undefined}
                        onEdit={teacher ? setEdit : undefined}
                        onCancel={teacher ? (session) => {
                            if (!window.confirm(`Cancel only the ${session.course} class on ${session.date} at ${session.start}?`)) return;
                            run(async () => {
                                await api("cancel-session", { id: session.id });
                                forgetSession(session.id);
                                await refresh();
                            });
                        } : undefined}
                        onAttendance={(id) => {
                            setCourse("");
                            setPage("Attendance");
                            setSelected(id);
                        }}
                    />
                )}
                {teacher && page === "Class Requests" && <ClassChangeRequests sessions={data.sessions} />}
                {page === "Attendance" && (
                    <AttendancePage
                        courses={courses} course={course} sessions={sessions} chosen={chosen}
                        lecturer={teacher} selected={selected} setSelected={setSelected}
                        edit={edit} onEdit={setEdit} onRemoved={forgetSession}
                        run={run} refresh={refresh} busy={busy}
                    />
                )}
                {page === "Announcements" && (
                    <>
                        {!teacher && notificationsAvailable && (
                            <button className="secondary" disabled={busy}
                                    onClick={() => run(enableNotifications)}>
                                Enable browser notifications
                            </button>
                        )}
                        {teacher && (
                            <section className="panel">
                                <h2>
                                    {announcement?.id
                                        ? "Edit announcement"
                                        : "Publish announcement or reminder"}
                                </h2>
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const form = e.currentTarget;
                                        const fd = Object.fromEntries(new FormData(form));
                                        run(async () => {
                                            await api("announcement", {
                                                ...fd,
                                                ...(announcement?.id ? { id: announcement.id } : {}),
                                            });
                                            setAnnouncement(null);
                                            form.reset();
                                            await refresh();
                                        });
                                    }}
                                    key={announcement?.id || "new"}
                                >
                                    <div className="form-grid">
                                        <Field label="Course">
                                            <select
                                                name="course"
                                                defaultValue={
                                                    announcement?.course || course || courses[0]?.code
                                                }
                                            >
                                                {courses.map((c) => (
                                                    <option key={c.code}>{c.code}</option>
                                                ))}
                                            </select>
                                        </Field>
                                        <Field label="Type">
                                            <select
                                                name="category"
                                                defaultValue={announcement?.category || "Announcement"}
                                            >
                                                <option>Announcement</option>
                                                <option>Reminder</option>
                                            </select>
                                        </Field>
                                    </div>
                                    <Field label="Title">
                                        <input
                                            name="title"
                                            required
                                            maxLength={150}
                                            defaultValue={announcement?.title || ""}
                                        />
                                    </Field>
                                    <Field label="Message">
                    <textarea
                        name="body"
                        required
                        maxLength={5000}
                        defaultValue={announcement?.body || ""}
                    />
                                    </Field>
                                    <div className="actions">
                                        <button>Publish</button>
                                        {announcement && (
                                            <button
                                                type="button"
                                                className="secondary"
                                                onClick={() => setAnnouncement(null)}
                                            >
                                                Cancel editing
                                            </button>
                                        )}
                                    </div>
                                </form>
                            </section>
                        )}
                        {data.announcements
                            .filter((a) => !course || a.course === course)
                            .map((a) => (
                                <article className="panel" key={a.id}>
                                    <div className="section-heading">
                                        <Badge>
                                            {a.course} · {a.category}
                                        </Badge>
                                        <small>
                                            {new Date(a.created * 1000).toLocaleString("en-MY", {
                                                timeZone: "Asia/Kuala_Lumpur",
                                            })}
                                        </small>
                                    </div>
                                    <h2>{a.title}</h2>
                                    <p className="prewrap">{a.body}</p>
                                    {teacher ? (
                                        <button
                                            className="secondary"
                                            onClick={() => {
                                                setAnnouncement(a);
                                                window.scrollTo(0, 0);
                                            }}
                                        >
                                            Edit
                                        </button>
                                    ) : (
                                        <button
                                            className="secondary"
                                            disabled={!!a.is_read}
                                            onClick={() =>
                                                run(async () => {
                                                    await api("read", { id: a.id });
                                                    await refresh();
                                                })
                                            }
                                        >
                                            {a.is_read ? "Read" : "Mark as read"}
                                        </button>
                                    )}
                                </article>
                            ))}
                    </>
                )}
                {teacher && page === "Reports" && (
                    <AttendanceReport courses={courses} sessions={data.sessions} />
                )}
                {page === "Account" && <AccountView key={data.user.id} user={data.user} onRefresh={refresh} resolvedTheme={resolvedTheme} />}
            </main>
            {edit && (
                <SessionForm
                    courses={courses}
                    existing={edit.id ? edit : null}
                    onClose={() => setEdit(null)}
                    onSaved={(id) => {
                        if (!edit.id) {
                            setCourse("");
                            setPage("Attendance");
                        }
                        setSelected(id);
                        setEdit(null);
                    }}
                    feedback={banner}
                    busy={busy}
                    run={run}
                    refresh={refresh}
                />
            )}
        </div>
    );
}
