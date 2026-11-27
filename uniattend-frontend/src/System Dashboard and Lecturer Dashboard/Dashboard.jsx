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
  ChevronsLeft,
  ChevronsRight,
  Clock,
} from "lucide-react";
import "./Connected.css";
import { Badge, Field } from "../User and System Management/FormElements";
import { PasswordPanel, QRPanel } from "../Location Verification and Attendance Session Management/AttendanceVerification";
import { RecordRow, SessionForm } from "../Location Verification and Attendance Session Management/SessionManagement";
import { api } from "../User and System Management/api";
import { campusDate, when } from "../User and System Management/campusTime";
import Timetable from "./Timetable";
import WeeklyAttendance from "./WeeklyAttendance";
import AttendanceReport from "./AttendanceReport";
import { enableNotifications, listenForNotifications, notificationsAvailable } from "./notifications";
import { AccountView, SignInView } from "../User and System Management/AccountViews";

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
    [login, setLogin] = useState({ email: "", password: "" }),
    [announcement, setAnnouncement] = useState(null);
  const inFlight = useRef(false);
  const sessionVersion = useRef(0);
  const lecturerDetails = useRef(null);
  useEffect(() => {
    lecturerDetails.current?.scrollIntoView({ block: "nearest" });
  }, [page, selected]);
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
        refresh().catch((e) =>
          setNotice("Connection lost: " + e.message),
        ),
      15000,
    );
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!data) return;
    const nextClose = data.sessions.reduce((nearest, session) => {
      const closes = Date.parse(`${session.date}T${session.closes}:00+08:00`) / 1000;
      return !session.attendanceClosed && closes > data.serverTime
        ? Math.min(nearest, closes)
        : nearest;
    }, Infinity);
    const delay = Math.ceil((nextClose - data.serverTime) * 1000);
    // The regular poll will reschedule deadlines farther away.
    if (delay > 15000 || !Number.isFinite(delay)) return;
    const timer = setTimeout(() => refresh().catch(() => {}), delay);
    return () => clearTimeout(timer);
  }, [data]);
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
      (s) => (teacher && page === "Overview") || !course || s.course === course,
    ),
    chosen = data?.sessions.find((s) => s.id === selected);
  const complete = sessions.filter((s) => s.attendanceClosed ?? s.ended),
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
  if (!data)
    return (
      <SignInView
        banner={banner}
        busy={busy}
        login={login}
        setLogin={setLogin}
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
      />
    );
  const nav = [
    ["Overview", LayoutDashboard],
    ["Timetable", CalendarDays],
    ["Attendance", ClipboardCheck],
    ["Announcements", Megaphone],
    ...(teacher ? [["Reports", BarChart3]] : []),
    ["Account", Settings],
  ];
  return (
    <div className={menuCollapsed ? "app-shell menu-collapsed" : "app-shell"}>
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
            <h1>{page === "Overview" ? `Hello, ${data.user.name}` : page}</h1>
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
        {page !== "Account" && page !== "Timetable" && page !== "Reports" &&
          (!teacher || page !== "Overview") && (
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
            {!teacher && <div className="stats">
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
            </div>}
            <div className="section-heading">
              <h2>
                {teacher ? "Your teaching courses" : "Your registered courses"}
              </h2>
              <small>Select a course to view attendance</small>
            </div>
            <div className="course-grid">
              {courses
                .filter((c) => teacher || !course || c.code === course)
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
                      if (teacher) setCourse(s.course);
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
                .filter((a) => teacher || !course || a.course === course)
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
        {page === "Attendance" && (
          <WeeklyAttendance courses={courses} sessions={sessions} selected={chosen}
            onSelect={setSelected} lecturer={teacher}
            onEdit={(id) => setEdit(sessions.find((s) => s.id === id))}
            run={run} refresh={refresh} busy={busy} />
        )}
        {teacher && page === "Attendance" && chosen && (
          <div id="lecturer-attendance-details" ref={lecturerDetails}>
            <button className="plain" onClick={() => setSelected(null)}>
              Close class details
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
                    : chosen.enabled && !chosen.attendanceClosed
                      ? "Scheduled"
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
              {Date.now() < Date.parse(`${chosen.date}T${chosen.closes}:00+08:00`) && (
                <div className="actions">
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
                      )
                    }
                  >
                    {chosen.enabled
                      ? "Close attendance"
                      : "Enable attendance"}
                  </button>
                </div>
              )}
              {!edit && !!chosen.qr && chosen.active && (
                <QRPanel
                  key={chosen.id + chosen.enabled}
                  session={chosen}
                  run={run}
                />
              )}
              {!edit && !!chosen.pw && chosen.active && (
                <PasswordPanel key={chosen.id} session={chosen} />
              )}
            </section>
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
          </div>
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
        {page === "Account" && <AccountView user={data.user} run={run} />}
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
