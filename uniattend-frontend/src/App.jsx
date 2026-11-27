import React, { useEffect, useRef, useState } from "react";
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
  Clock,
} from "lucide-react";
import "./styles/Connected.css";
import { Badge, Field } from "./components/FormElements";
import { CheckIn, QRPanel } from "./features/attendance/AttendanceVerification";
import { RecordRow, SessionForm } from "./features/attendance/SessionManagement";
import { api, apiFetch } from "./services/api";
import { campusDate, when } from "./utils/campusTime";
import Timetable from "./features/attendance/Timetable";

export default function App() {
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [page, setPage] = useState("Overview"),
    [course, setCourse] = useState(""),
    [selected, setSelected] = useState(null),
    [edit, setEdit] = useState(null),
    [notice, setNotice] = useState(null),
    [busy, setBusy] = useState(false),
    [login, setLogin] = useState({ email: "", password: "" }),
    [announcement, setAnnouncement] = useState(null);
  const inFlight = useRef(false);
  const sessionVersion = useRef(0);
  async function refresh() {
    const version = sessionVersion.current;
    try {
      const d = await api("state");
      if (version === sessionVersion.current) setData(d);
      return d;
    } catch (e) {
      if (e.status === 401) setData(null);
      else throw e;
    } finally {
      setLoading(false);
    }
  }
  async function run(fn, message) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      if (message) setNotice({ text: message });
    } catch (e) {
      setNotice({ text: e.message, error: true });
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }
  useEffect(() => {
    refresh().catch((e) => setNotice({ text: e.message, error: true }));
    const t = setInterval(
      () =>
        refresh().catch((e) =>
          setNotice({ text: "Connection lost: " + e.message, error: true }),
        ),
      15000,
    );
    return () => clearInterval(t);
  }, []);
  const teacher = data?.user.role === "lecturer",
    courses = data?.courses || [],
    sessions = (data?.sessions || []).filter(
      (s) => !course || s.course === course,
    ),
    chosen = data?.sessions.find((s) => s.id === selected);
  const complete = sessions.filter((s) => s.ended),
    records = complete.flatMap((s) => s.records),
    present = records.filter((r) => r.status === "Present").length,
    absent = records.filter((r) => r.status === "Absent").length,
    pending = sessions
      .flatMap((s) => s.records)
      .filter((r) => r.status === "Pending Review").length,
    rate =
      present + absent
        ? Math.round((present / (present + absent)) * 100)
        : null;
  const navigate = (p) => {
    setPage(p);
    setSelected(null);
  };
  const courseClick = (code) => {
    setCourse(code);
    navigate("Attendance");
  };
  const banner = notice && (
    <div
      role={notice.error ? "alert" : "status"}
      className={"notice " + (notice.error ? "error" : "")}
    >
      {notice.text}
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
  if (!data)
    return (
      <main className="login">
        <section className="login-story">
          <GraduationCap size={52} />
          <h1>
            Every class.
            <br />
            Every student.
            <br />
            <em>Accounted for.</em>
          </h1>
          <p>Your courses, timetable and attendance in one place.</p>
        </section>
        <section className="login-card">
          <div className="brand">
            <GraduationCap /> UniAttend
          </div>
          <h2>Welcome back</h2>
          <p>Sign in to your student or lecturer account.</p>
          {banner}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api("login", login);
                setCourse("");
                setSelected(null);
                setPage("Overview");
                await refresh();
              });
            }}
          >
            <Field label="Email">
              <input
                type="email"
                autoComplete="username"
                required
                value={login.email}
                onChange={(e) => setLogin({ ...login, email: e.target.value })}
              />
            </Field>
            <Field label="Password">
              <input
                type="password"
                autoComplete="current-password"
                required
                value={login.password}
                onChange={(e) =>
                  setLogin({ ...login, password: e.target.value })
                }
              />
            </Field>
            <button disabled={busy}>Sign in</button>
          </form>
          <details>
            <summary>Demo accounts</summary>
            <p>
              Lecturer: lecturer1@uniattend.test
              <br />
              Password: Lecturer123!
            </p>
            <p>
              Student: st007@uniattend.test
              <br />
              Password: Student123!
            </p>
            <small>
              Demo accounts must first be created with the seed command. Use
              separate browser profiles to test both roles at once. More
              accounts are listed in README.
            </small>
          </details>
        </section>
      </main>
    );
  const nav = [
    ["Overview", LayoutDashboard],
    ["Timetable", CalendarDays],
    ...(teacher ? [["Class Management", Settings]] : []),
    ["Attendance", ClipboardCheck],
    ["Announcements", Megaphone],
    ["Reports", BarChart3],
    ["Account", Settings],
  ];
  return (
    <div className="app-shell">
      <aside>
        <div className="brand">
          <GraduationCap /> UniAttend
        </div>
        <small className="portal-label">
          {teacher ? "LECTURER" : "STUDENT"} PORTAL
        </small>
        <nav>
          {nav.map(([p, Icon]) => (
            <button
              key={p}
              className={page === p ? "active" : ""}
              onClick={() => navigate(p)}
            >
              <Icon size={19} />
              {p}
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
            <small>SEMESTER 1 · ACADEMIC PORTAL</small>
            <h1>{page === "Overview" ? `Hello, ${data.user.name}` : page}</h1>
            <p>
              {page === "Overview"
                ? "Stay connected to your classes and keep attendance on track."
                : "Manage your academic day with UniAttend."}
            </p>
          </div>
          <div className="header-actions">
            <div className="date">
              <Clock size={17} />
              {campusDate()}
              <small>Malaysia time · UTC+8</small>
            </div>
            <button
              type="button"
              className="secondary logout-button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("logout", {});
                  sessionVersion.current += 1;
                  setData(null);
                  setEdit(null);
                  setAnnouncement(null);
                  setLogin({ email: "", password: "" });
                })
              }
            >
              <LogOut size={16} aria-hidden="true" /> Log out
            </button>
          </div>
        </header>
        {!edit && banner}
        {busy && (
          <div className="busy" role="status">
            Saving / checking…
          </div>
        )}
        {page !== "Account" && page !== "Timetable" && (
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
          </div>
        )}
        {page === "Overview" && (
          <>
            <div className="stats">
              {[
                ["Courses", courses.length],
                ["Attendance rate", rate === null ? "—" : rate + "%"],
                ["Open sessions", sessions.filter((s) => s.active).length],
                ["Pending reviews", pending],
              ].map(([k, v]) => (
                <section className="stat" key={k}>
                  <small>{k}</small>
                  <strong>{v}</strong>
                </section>
              ))}
            </div>
            <div className="section-heading">
              <h2>
                {teacher ? "Your teaching courses" : "Your registered courses"}
              </h2>
              <small>Select a course to view attendance</small>
            </div>
            <div className="course-grid">
              {courses
                .filter((c) => !course || c.code === course)
                .map((c, i) => (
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
            <section className="panel">
              <h2>Class reminders</h2>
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
              <h2>Latest announcements</h2>
              {data.announcements
                .filter((a) => !course || a.course === course)
                .slice(0, 3)
                .map((a) => (
                  <article key={a.id}>
                    <Badge>{a.course}</Badge>
                    <h3>{a.title}</h3>
                    <p className="prewrap">{a.body}</p>
                  </article>
                ))}
            </section>
          </>
        )}
        {page === "Timetable" && (
          <Timetable
            courses={courses}
            sessions={data.sessions}
            onSchedule={teacher ? () => setEdit({}) : undefined}
            onAttendance={(id) => {
              setCourse("");
              setPage("Attendance");
              setSelected(id);
            }}
          />
        )}
        {["Class Management", "Attendance"].includes(page) && (
          <>
            <div className="section-heading">
              <h2>
                {course
                  ? `${course} · ${courses.find((c) => c.code === course)?.name}`
                  : "Class sessions"}
              </h2>
              {teacher && (
                <button onClick={() => setEdit({})}>+ Schedule class</button>
              )}
            </div>
            {course && (
              <p>
                {courses.find((c) => c.code === course)?.description} ·{" "}
                {courses.find((c) => c.code === course)?.lecturer}
              </p>
            )}
            {!chosen && (
              <section className="panel">
                {sessions
                  .slice()
                  .sort((a, b) =>
                    (b.date + b.start).localeCompare(a.date + a.start),
                  )
                  .map((s) => (
                    <button
                      className="session-row"
                      key={s.id}
                      onClick={() => setSelected(s.id)}
                    >
                      <div>
                        <strong>
                          {s.course} · {s.room}
                        </strong>
                        <small>
                          {when(s)} · Attendance {s.opens}–{s.closes}
                        </small>
                      </div>
                      <div>
                        <Badge>
                          {s.active ? "Open" : s.ended ? "Ended" : "Closed"}
                        </Badge>
                        {!teacher && <Badge>{s.records[0]?.status}</Badge>}
                        <ChevronRight size={18} />
                      </div>
                    </button>
                  ))}
                {!sessions.length && <p>No sessions for this course.</p>}
              </section>
            )}
            {chosen && (
              <>
                <button className="plain" onClick={() => setSelected(null)}>
                  ← All sessions
                </button>
                <section className="panel">
                  <div className="section-heading">
                    <div>
                      <Badge>{chosen.course}</Badge>
                      <h2>{when(chosen)}</h2>
                      <p>
                        {chosen.room} · Attendance window: {chosen.opens}–
                        {chosen.closes}
                      </p>
                    </div>
                    <Badge>
                      {chosen.active
                        ? "Open"
                        : chosen.ended
                          ? "Ended"
                          : "Closed"}
                    </Badge>
                  </div>
                  <div className="chips">
                    <Badge>{chosen.qr ? "QR required" : "QR off"}</Badge>
                    <Badge>
                      {chosen.gps ? "Location required" : "Location off"}
                    </Badge>
                    <Badge>
                      {chosen.pw ? "Password required" : "Password off"}
                    </Badge>
                  </div>
                  {teacher && !chosen.ended && (
                    <div className="actions">
                      <button
                        className="secondary"
                        onClick={() => setEdit(chosen)}
                      >
                        Edit settings
                      </button>
                      <button
                        onClick={() =>
                          run(
                            async () => {
                              await api("toggle", {
                                id: chosen.id,
                                enabled: !chosen.enabled,
                              });
                              await refresh();
                            },
                            chosen.enabled
                              ? "Attendance disabled."
                              : "Attendance enabled for the configured time window.",
                          )
                        }
                      >
                        {chosen.enabled
                          ? "Close attendance"
                          : "Enable attendance"}
                      </button>
                    </div>
                  )}
                  {teacher && !!chosen.qr && chosen.active && (
                    <QRPanel
                      key={chosen.id + chosen.enabled}
                      session={chosen}
                      run={run}
                    />
                  )}
                </section>
                {teacher ? (
                  <section className="panel">
                    <h2>Student roster & manual reviews</h2>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Attendance / request</th>
                            <th>Review or correct</th>
                          </tr>
                        </thead>
                        <tbody>
                          {chosen.records.map((r) => (
                            <RecordRow
                              key={r.student}
                              r={r}
                              s={chosen}
                              run={run}
                              refresh={refresh}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ) : (
                  <CheckIn
                    key={chosen.id}
                    s={chosen}
                    run={run}
                    refresh={refresh}
                  />
                )}
              </>
            )}
          </>
        )}
        {page === "Announcements" && (
          <>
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
                    }, "Announcement published.");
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
        {page === "Reports" && (
          <>
            <div className="stats">
              {[
                ["Present", present],
                ["Absent", absent],
                ["Pending review", pending],
                ["Attendance rate", rate === null ? "—" : rate + "%"],
              ].map(([k, v]) => (
                <section className="stat" key={k}>
                  <small>{k}</small>
                  <strong>{v}</strong>
                </section>
              ))}
            </div>
            <section className="panel">
              <h2>Attendance summary</h2>
              <p>
                Rates use ended classes: present ÷ (present + absent). Pending
                reviews and excused records are excluded. Unmarked records
                become absent after class ends.
              </p>
              <div className="actions">
                <button
                  onClick={() =>
                    run(async () => {
                      const r = await apiFetch(
                        "export?course=" + encodeURIComponent(course),
                      );
                      if (!r.ok)
                        throw new Error("Export failed. Please sign in again.");
                      const url = URL.createObjectURL(await r.blob());
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `attendance-${course || "all"}-${campusDate()}.csv`;
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    })
                  }
                >
                  Export CSV
                </button>
                <button className="secondary" onClick={() => window.print()}>
                  Print / Save PDF
                </button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Date</th>
                      <th>Student</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.flatMap((s) =>
                      s.records.map((r) => (
                        <tr key={s.id + r.student}>
                          <td>{s.course}</td>
                          <td>
                            {s.date} {s.start}
                          </td>
                          <td>
                            {r.name} · {r.student}
                          </td>
                          <td>
                            <Badge>{r.status}</Badge>
                          </td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
        {page === "Account" && (
          <section className="panel">
            <h2>Change password</h2>
            <p>
              {data.user.name} · {data.user.email}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.target;
                run(async () => {
                  await api("password", Object.fromEntries(new FormData(form)));
                  form.reset();
                }, "Password changed in Firebase.");
              }}
            >
              <Field label="Current password">
                <input
                  type="password"
                  name="current"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Field label="New password (10–128 characters)">
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={128}
                  required
                />
              </Field>
              <button>Change password</button>
            </form>
          </section>
        )}
        <footer>
          UniAttend · Connected attendance portal · Refreshes every 15 seconds
        </footer>
      </main>
      {edit && (
        <SessionForm
          courses={courses}
          existing={edit.id ? edit : null}
          onClose={() => setEdit(null)}
          feedback={banner}
          busy={busy}
          run={run}
          refresh={refresh}
        />
      )}
    </div>
  );
}
