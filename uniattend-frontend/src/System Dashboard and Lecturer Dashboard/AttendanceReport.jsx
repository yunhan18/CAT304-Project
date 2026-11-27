import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { Field } from "../User and System Management/FormElements";
import { campusDate } from "../User and System Management/campusTime";

function studentAttendance(courses, sessions) {
  const byCourse = new Map(courses.map((course) => [
    course.code,
    new Map(course.students.map((student) => [
      student.id,
      { id: student.id, name: student.name, course: course.code, present: 0, absent: 0 },
    ])),
  ]));

  for (const session of sessions) {
    if (!(session.attendanceClosed ?? session.ended)) continue;
    const students = byCourse.get(session.course);
    if (!students) continue;
    for (const record of session.records) {
      const student = students.get(record.student) ?? {
        id: record.student, name: record.name, course: session.course, present: 0, absent: 0,
      };
      students.set(record.student, student);
      if (record.status === "Present") student.present++;
      if (record.status === "Absent") student.absent++;
    }
  }

  return [...byCourse.values()].flatMap((students) => [...students.values()]).map((student) => {
    const total = student.present + student.absent;
    return {
      ...student,
      band: !total ? "unrated" : student.present * 100 < total * 80 ? "below" : "met",
      rate: total ? Math.floor(student.present * 10000 / total) / 100 + "%" : "—",
    };
  }).sort((a, b) => a.course.localeCompare(b.course) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

const bandLabels = { below: "Below 80%", met: "80% and above", unrated: "No results yet" };

function exportReport(rows, course) {
  const values = [
    ["Course", "Student", "Student ID", "Present", "Absent", "Attendance rate", "Threshold"],
    ...rows.map((row) => [row.course, row.name, row.id, row.present, row.absent, row.rate, bandLabels[row.band]]),
  ];
  const csv = values.map((row) => row.map((value) => {
    const cell = String(value);
    const safe = /^[\s]*[=+\-@]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `attendance-report-${course || "all"}-${campusDate()}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AttendanceReport({ courses, sessions }) {
  const [course, setCourse] = useState("");
  const [band, setBand] = useState("");
  const rows = studentAttendance(courses, sessions).filter((row) =>
    (!course || row.course === course) && (!band || row.band === band),
  );

  return (
    <section className="panel attendance-report" aria-labelledby="attendance-report-heading">
      <div className="section-heading">
        <h2 id="attendance-report-heading">Student attendance</h2>
        <div className="actions">
          <button type="button" className="secondary" disabled={!rows.length} onClick={() => exportReport(rows, course)}>
            <Download size={16} aria-hidden="true" /> Export CSV
          </button>
          <button type="button" className="secondary" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" /> Print / Save PDF
          </button>
        </div>
      </div>
      <div className="report-filters">
        <Field label="Course">
          <select value={course} onChange={(event) => setCourse(event.target.value)}>
            <option value="">All teaching courses</option>
            {courses.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.name}</option>)}
          </select>
        </Field>
        <Field label="Attendance rate">
          <select value={band} onChange={(event) => setBand(event.target.value)}>
            <option value="">All attendance rates</option>
            <option value="below">{bandLabels.below}</option>
            <option value="met">{bandLabels.met}</option>
          </select>
        </Field>
      </div>
      <p className="report-caption">
        Rates use closed attendance windows. Present ÷ (Present + Absent).
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Student</th><th scope="col">Course</th><th scope="col">Present</th>
              <th scope="col">Absent</th><th scope="col">Attendance rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={JSON.stringify([row.course, row.id])}>
                <td><strong>{row.name}</strong><small>{row.id}</small></td>
                <td>{row.course}</td>
                <td>{row.present}</td>
                <td>{row.absent}</td>
                <td>
                  <span className={`report-rate report-rate-${row.band}`}>
                    {row.band === "unrated" ? bandLabels.unrated : row.rate}
                  </span>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5}>No students match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
