import { useEffect, useRef } from "react";
import { Badge } from "../User and System Management/FormElements";
import { api } from "../User and System Management/api";
import { when } from "../User and System Management/campusTime";
import { PasswordPanel, QRPanel } from "./AttendanceVerification";
import { RecordRow } from "./SessionManagement";
import WeeklyAttendance from "./WeeklyAttendance";
import "./Attendance.css";

export default function AttendancePage({
  courses, course, sessions, chosen, lecturer, selected, setSelected,
  edit, onEdit, onRemoved, run, refresh, busy,
}) {
  const lecturerDetails = useRef(null);
  const lecturerRoster = useRef(null);
  const reviewRequested = useRef(false);
  useEffect(() => {
    if (reviewRequested.current && lecturerRoster.current) {
      reviewRequested.current = false;
      lecturerRoster.current.focus();
      return;
    }
    lecturerDetails.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  function reviewSession(id) {
    if (selected === id) {
      lecturerRoster.current?.focus();
      return;
    }
    reviewRequested.current = true;
    setSelected(id);
  }
  function removeSession(session) {
    const upcoming = Date.now() < Date.parse(`${session.date}T${session.start}:00+08:00`);
    const message = upcoming
      ? `Cancel the ${session.course} class on ${session.date} at ${session.start}?`
      : `Remove the ${session.course} class on ${session.date} at ${session.start} and all its attendance records? This cannot be undone.`;
    if (!window.confirm(message)) return;
    run(async () => {
      await api(upcoming ? "cancel-session" : "remove-session", { id: session.id });
      onRemoved(session.id);
      await refresh();
    });
  }
  return (
    <>
      <WeeklyAttendance key={course} courses={courses} sessions={sessions} selected={chosen}
        course={course}
        onSelect={setSelected} lecturer={lecturer}
        onEdit={(id) => onEdit(sessions.find((session) => session.id === id))}
        onReview={reviewSession} onRemove={removeSession}
        run={run} refresh={refresh} busy={busy} />
      {lecturer && chosen && (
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
              <Badge>
                {chosen.face ? "Facial verification required" : "Facial verification off"}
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
            <h2 ref={lecturerRoster} tabIndex={-1}>Student roster & manual reviews</h2>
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
                      key={JSON.stringify([chosen.id, r.student])}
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
    </>
  );
}
