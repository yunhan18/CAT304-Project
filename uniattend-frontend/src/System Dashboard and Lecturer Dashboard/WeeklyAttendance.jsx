import { Fragment, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { campusWeekStart } from "../User and System Management/campusTime";
import { CheckIn, submitCheckIn } from "../Location Verification and Attendance Session Management/AttendanceVerification";

const dateLabel = new Intl.DateTimeFormat("en-MY", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
const dateKey = (date) => date.toISOString().slice(0, 10);

export default function WeeklyAttendance({ courses, sessions, selected, onSelect, lecturer, onEdit, run, refresh, busy }) {
  const [selectedWeek, setSelectedWeek] = useState(null);
  const [entry, setEntry] = useState(null);
  const monday = campusWeekStart(selected?.date ?? selectedWeek ?? undefined);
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
  const statuses = lecturer ? [] : rows.filter((row) => row.attendanceClosed ?? row.ended)
    .map((row) => row.status);
  const present = statuses.filter((status) => status === "Present").length;
  const absent = statuses.filter((status) => status === "Absent").length;
  const total = present + absent;

  function changeWeek(offset) {
    setSelectedWeek(dateKey(campusWeekStart(start, offset)));
    setEntry(null);
    onSelect(null);
  }

  function submit(row) {
    if (row.pw || row.qr) {
      setEntry({ id: row.id, reviewOnly: false });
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
                          <button type="button" className="plain attendance-edit-link" disabled={busy}
                            onClick={() => onEdit(row.id)}>
                            Edit
                          </button>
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
      {!lecturer && <div className="weekly-attendance-summary" aria-live="polite">
        <p>Present: {present}/{total}</p>
        <p>Percentage: {total ? Math.round(present / total * 100) + "%" : "—"}</p>
      </div>}
    </section>
  );
}
