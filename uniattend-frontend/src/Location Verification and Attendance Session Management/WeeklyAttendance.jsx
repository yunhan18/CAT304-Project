import { Fragment, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, EllipsisVertical } from "lucide-react";
import { campusWeekStart, scheduledWeek } from "../User and System Management/campusTime";
import { CheckIn, submitCheckIn } from "./AttendanceVerification";

const dateLabel = new Intl.DateTimeFormat("en-MY", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
const dateKey = (date) => date.toISOString().slice(0, 10);

function attendanceTotals(sessions) {
  let present = 0;
  let total = 0;
  for (const session of sessions) {
    if (!(session.attendanceClosed ?? session.ended)) continue;
    const status = session.records[0]?.status;
    if (status === "Present") present++;
    if (status === "Present" || status === "Absent") total++;
  }
  return { present, total, percentage: total ? Math.round(present / total * 100) + "%" : "—" };
}

export default function WeeklyAttendance({ courses, course, sessions, selected, onSelect, lecturer, onEdit, onReview, onRemove, run, refresh, busy }) {
  const [selectedWeek, setSelectedWeek] = useState(null);
  const [entry, setEntry] = useState(null);
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);
  const week = selected?.date ?? selectedWeek;
  const monday = week ? campusWeekStart(week) : scheduledWeek(sessions);
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  const start = dateKey(monday);
  const end = dateKey(sunday);
  const courseNames = new Map(courses.map((course) => [course.code, course.name]));
  const rows = sessions.filter((session) => session.date >= start && session.date <= end)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
    .map((session) => {
      const status = session.records[0]?.status;
      return {
        ...session,
        status: status === "Not marked" ? "" : status ?? "",
        canSubmit: session.active && (status === "Not marked" || status === "Absent"),
      };
    });
  const weekly = lecturer ? null : attendanceTotals(rows);
  const overall = lecturer ? [] : courses
    .filter((item) => !course || item.code === course)
    .map((item) => ({
      code: item.code,
      ...attendanceTotals(sessions.filter((session) => session.course === item.code)),
    }));

  function changeWeek(offset) {
    setSelectedWeek(dateKey(campusWeekStart(start, offset)));
    setEntry(null);
    onSelect(null);
  }

  function submit(row) {

    if (row.pw || row.qr || row.face) {

        setEntry({
            id: row.id,
            reviewOnly: false
        });

        return;
    }
    run(async () => {
      await submitCheckIn(row);
      await refresh();
    });
  }

  return (
    <section className="panel weekly-attendance" aria-label="Weekly attendance">
      <div className="attendance-week">
        <button type="button" className="secondary" aria-label="Previous week" onClick={() => changeWeek(-1)}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <strong aria-live="polite">{dateLabel.format(monday)} – {dateLabel.format(sunday)}</strong>
        <button type="button" className="secondary" aria-label="Next week" onClick={() => changeWeek(1)}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th><th scope="col">Time</th><th scope="col">Course</th><th scope="col">Status</th>
              {lecturer && <th scope="col">Attendance</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const canReview = row.status === "Absent" && !row.canSubmit;
              const formOpen = entry?.id === row.id && (entry.reviewOnly ? canReview : row.canSubmit);
              const classSize = row.records.length;
              const classPresent = row.records.filter((record) => record.status === "Present").length;
              return (
                <Fragment key={row.id}>
                  <tr>
                    <td>{dateLabel.format(new Date(row.date + "T00:00:00Z"))}</td>
                    <td>{row.start}–{row.end}</td>
                    <td>{row.course} · {courseNames.get(row.course) || row.room}</td>
                    <td>
                      {lecturer ? (
                        <div className="attendance-status">
                          <button type="button" className="plain attendance-status-link"
                            aria-expanded={selected?.id === row.id}
                            aria-controls={selected?.id === row.id ? "lecturer-attendance-details" : undefined}
                            onClick={() => {
                              setSelectedWeek(start);
                              onSelect(selected?.id === row.id ? null : row.id);
                            }}>
                            {row.active ? "Open" : row.enabled && !(row.attendanceClosed ?? row.ended) ? "Scheduled" : "Closed"}
                          </button>
                          <button type="button" className="plain session-actions"
                            aria-label={`Actions for ${row.course} on ${row.date} at ${row.start}`}
                            aria-expanded={menu?.id === row.id}
                            onClick={(event) => {
                              if (menu?.id === row.id) {
                                setMenu(null);
                                return;
                              }
                              const trigger = event.currentTarget;
                              const rect = trigger.getBoundingClientRect();
                              const above = window.innerHeight - rect.bottom < 150;
                              setMenu({
                                id: row.id,
                                trigger,
                                position: {
                                  left: Math.max(8, Math.min(rect.left, window.innerWidth - 128)),
                                  ...(above ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
                                },
                              });
                            }}>
                              <EllipsisVertical size={18} aria-hidden="true" />
                          </button>
                          {menu?.id === row.id && createPortal(
                            <div className="session-actions-list" style={menu.position}
                              onBlur={(event) => {
                                if (event.relatedTarget !== menu.trigger &&
                                  !event.currentTarget.contains(event.relatedTarget)) setMenu(null);
                              }}
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  event.preventDefault();
                                  menu.trigger.focus({ preventScroll: true });
                                  setMenu(null);
                                }
                              }}
                              onClick={() => setMenu(null)}>
                              <button type="button" className="plain" disabled={busy} autoFocus={!busy}
                                onClick={() => onEdit(row.id)}>Edit</button>
                              <button type="button" className="plain" onClick={() => {
                                setSelectedWeek(start);
                                onReview(row.id);
                              }} autoFocus={busy}>Review</button>
                              <button type="button" className="plain session-remove" disabled={busy}
                                onClick={() => onRemove(row)}>
                                {Date.now() < Date.parse(`${row.date}T${row.start}:00+08:00`) ? "Cancel class" : "Remove"}
                              </button>
                            </div>,
                            document.body,
                          )}
                        </div>
                      ) : row.canSubmit ? (
                        <button type="button" className="secondary" disabled={busy || formOpen}
                          onClick={() => submit(row)}>
                          Submit attendance
                        </button>
                      ) : row.status}
                      {!lecturer && canReview && !formOpen && (
                        <button type="button" className="plain attendance-review"
                          onClick={() => setEntry({ id: row.id, reviewOnly: true })}>
                          Request review
                        </button>
                      )}
                    </td>
                    {lecturer && (
                      <td>
                        <div>Present: {classPresent}/{classSize}</div>
                        <div>Percentage: {classSize ? Math.round(classPresent / classSize * 100) + "%" : "—"}</div>
                      </td>
                    )}
                  </tr>
                  {!lecturer && formOpen && (
                    <tr><td colSpan={4}>
                      <CheckIn key={row.id + entry.reviewOnly} s={row} reviewOnly={entry.reviewOnly}
                        run={run} refresh={refresh} busy={busy} onCancel={() => setEntry(null)} />
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
            {!rows.length && <tr><td colSpan={lecturer ? 5 : 4}>No classes this week.</td></tr>}
          </tbody>
        </table>
      </div>
      {weekly && (
        <div className="weekly-attendance-summary" aria-live="polite">
          <p>Present: {weekly.present}/{weekly.total}</p>
          <p>Percentage: {weekly.percentage}</p>
          {overall.length > 0 && (
            <div className="overall-attendance">
              {overall.map((item) => (
                <p key={item.code}>
                  {overall.length > 1 && `${item.code} · `}
                  <strong>Overall attendance:</strong> {item.percentage} ({item.present}/{item.total})
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
