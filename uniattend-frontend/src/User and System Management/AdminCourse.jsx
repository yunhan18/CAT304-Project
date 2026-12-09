import { useState } from "react";
import { Field } from "./FormElements";

const empty = { code: "", name: "", lecturerId: "", semesterId: "" };

export default function AdminCourse({ accounts, courses, semesters, busy, save }) {
    const [term, setTerm] = useState({ name: "", startDate: "", endDate: "" });
    const [form, setForm] = useState(empty);
    const [editing, setEditing] = useState(false);
    const [assignment, setAssignment] = useState({ lecturerId: "", codes: [] });
    const lecturers = accounts.filter(({ role, status }) => role === "lecturer" && status === "Active");

    function change(event) {
        setForm({ ...form, [event.target.name]: event.target.value });
    }

    async function submit(event) {
        event.preventDefault();
        if (await save("course", { ...form, editing }, `Course ${form.code.toUpperCase()} saved.`)) {
            setForm(empty);
            setEditing(false);
        }
    }

    return (
        <>
            <section className="panel">
                <h2>{term.id ? "Edit semester" : "Add semester"}</h2>
                <form className="admin-fields" onSubmit={async (event) => {
                    event.preventDefault();
                    if (await save("semester", term, "Semester saved.")) setTerm({ name: "", startDate: "", endDate: "" });
                }}>
                    <Field label="Semester name">
                        <input required value={term.name} onChange={(event) => setTerm({ ...term, name: event.target.value })} />
                    </Field>
                    <Field label="Start date">
                        <input type="date" required value={term.startDate} onChange={(event) => setTerm({ ...term, startDate: event.target.value })} />
                    </Field>
                    <Field label="End date">
                        <input type="date" required min={term.startDate} value={term.endDate} onChange={(event) => setTerm({ ...term, endDate: event.target.value })} />
                    </Field>
                    <div className="admin-actions">
                        <button disabled={busy}>Save semester</button>
                        {term.id && <button type="button" className="secondary" disabled={busy}
                                            onClick={() => setTerm({ name: "", startDate: "", endDate: "" })}>Cancel edit</button>}
                    </div>
                </form>
                {semesters.map((semester) => (
                    <div key={semester.id} className="admin-roster-row">
                        <span>{semester.name} · {semester.startDate} – {semester.endDate}</span>
                        <div className="admin-actions">
                            <button type="button" className="secondary" disabled={busy} onClick={() => setTerm(semester)}>Edit</button>
                            <button type="button" className="secondary" disabled={busy} onClick={() => {
                                if (window.confirm(`Delete semester ${semester.name}?`)) {
                                    save("delete-semester", { id: semester.id }, "Semester deleted.");
                                }
                            }}>Delete</button>
                        </div>
                    </div>
                ))}
            </section>
            <section className="panel">
                <h2>{editing ? "Edit course" : "Add course"}</h2>
                <form className="admin-fields" onSubmit={submit}>
                    <Field label="Course code">
                        <input name="code" value={form.code} onChange={change} required readOnly={editing} maxLength={32} />
                    </Field>
                    <Field label="Course name">
                        <input name="name" value={form.name} onChange={change} required maxLength={150} />
                    </Field>
                    <Field label="Lecturer">
                        <select name="lecturerId" value={form.lecturerId} onChange={change}>
                            <option value="">Unassigned</option>
                            {form.lecturerId && !lecturers.some(({ id }) => id === form.lecturerId) && (
                                <option value={form.lecturerId} disabled>Currently assigned (inactive)</option>
                            )}
                            {lecturers.map((lecturer) => <option key={lecturer.id} value={lecturer.id}>{lecturer.name} ({lecturer.idNumber})</option>)}
                        </select>
                    </Field>
                    <Field label="Semester">
                        <select name="semesterId" value={form.semesterId} onChange={change}>
                            <option value="">No semester assigned</option>
                            {semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name}</option>)}
                        </select>
                    </Field>
                    <div className="admin-actions">
                        <button disabled={busy}>Save course</button>
                        {editing && (
                            <button type="button" className="secondary" onClick={() => { setForm(empty); setEditing(false); }}>
                                Cancel edit
                            </button>
                        )}
                    </div>
                </form>
            </section>
            <section className="panel">
                <h2>Lecturer course assignments</h2>
                <form onSubmit={(event) => {
                    event.preventDefault();
                    save("lecturer-courses", assignment, "Lecturer assignments saved.");
                }}>
                    <Field label="Lecturer">
                        <select value={assignment.lecturerId} required onChange={(event) => {
                            const lecturerId = event.target.value;
                            setAssignment({ lecturerId, codes: courses
                                    .filter((course) => course.lecturer_id === lecturerId).map((course) => course.code) });
                        }}>
                            <option value="">Select a lecturer</option>
                            {lecturers.map((lecturer) => <option key={lecturer.id} value={lecturer.id}>{lecturer.name}</option>)}
                        </select>
                    </Field>
                    {assignment.lecturerId && (
                        <div className="admin-actions">
                            {courses.map((course) => (
                                <label key={course.code}>
                                    <input type="checkbox" checked={assignment.codes.includes(course.code)} onChange={(event) => {
                                        const codes = event.target.checked ? [...assignment.codes, course.code]
                                            : assignment.codes.filter((code) => code !== course.code);
                                        setAssignment({ ...assignment, codes });
                                    }} />
                                    {course.code}
                                </label>
                            ))}
                            <button disabled={busy}>Save assignments</button>
                        </div>
                    )}
                </form>
            </section>
            <section className="panel">
                <h2>Courses</h2>
                {courses.length === 0 && <p>No courses have been added.</p>}
                <div className="admin-table">
                    <table>
                        <thead><tr><th>Code</th><th>Name</th><th>Lecturer</th><th>Semester</th><th>Students</th><th>Action</th></tr></thead>
                        <tbody>
                        {courses.map((course) => (
                            <tr key={course.code}>
                                <td>{course.code}</td><td>{course.name}</td><td>{course.lecturer || "Unassigned"}</td>
                                <td>{semesters.find((semester) => semester.id === course.semesterId)?.name ?? "—"}</td>
                                <td>{course.students.length}</td>
                                <td><button type="button" className="secondary" disabled={busy} onClick={() => {
                                    setEditing(true);
                                    setForm({ code: course.code, name: course.name, lecturerId: course.lecturer_id || "", semesterId: course.semesterId || "" });
                                }}>Edit</button>
                                    <button type="button" className="secondary" disabled={busy} onClick={() => {
                                        if (window.confirm(`Delete unused course ${course.code}?`)) {
                                            save("delete-course", { code: course.code }, "Course deleted.");
                                        }
                                    }}>Delete</button></td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </>
    );
}
