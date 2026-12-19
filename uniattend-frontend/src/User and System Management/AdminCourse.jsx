import { useState } from "react";
import AdminSelect from "./AdminSelect";
import { Field } from "./FormElements";
import { STUDENT_FACULTIES } from "./AuthPage";

const empty = {
    code: "",
    name: "",
    school: "",
    firstLecturerId: "",
    secondLecturerId: "",
    semesterId: "",
};

const emptyTerm = { name: "", startDate: "", endDate: "" };

export default function AdminCourse({ accounts, courses, semesters, busy, save }) {
    const [term, setTerm] = useState(emptyTerm);
    const [form, setForm] = useState(empty);
    const [editing, setEditing] = useState(false);
    const [assignment, setAssignment] = useState({ lecturerId: "", codes: [] });
    const [errors, setErrors] = useState({});
    const allLecturers = accounts.filter(({ role }) => role === "lecturer");
    const lecturers = allLecturers.filter(({ status }) => status === "Active");
    const schoolOptions = STUDENT_FACULTIES.map((school) => ({ value: school, label: school }));
    const assignedLecturers = [form.firstLecturerId, form.secondLecturerId].filter(Boolean);
    // Keep current assignments editable while restricting new choices to the selected school.
    const lecturerOptions = allLecturers
        .filter((lecturer) => (lecturer.status === "Active" && lecturer.department === form.school) ||
            assignedLecturers.includes(lecturer.id))
        .map((lecturer) => ({
            value: lecturer.id,
            label: `${lecturer.name} (${lecturer.idNumber})${lecturer.status !== "Active" ? " · inactive" :
                lecturer.department !== form.school ? " · current assignment" : ""}`,
        }));
    const semesterOptions = semesters.map((semester) => ({ value: semester.id, label: semester.name }));
    const courseOptions = courses.map((course) => ({ value: course.code, label: `${course.code} · ${course.name}` }));

    function updateForm(name, value) {
        setForm((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: "" }));
    }

    async function submit(event) {
        event.preventDefault();
        const nextErrors = {};
        if (!form.code.trim()) nextErrors.code = "Course code not entered.";
        if (!form.name.trim()) nextErrors.name = "Course name not entered.";
        if (!form.school) nextErrors.school = "Select the school providing this course.";
        if (form.secondLecturerId && !form.firstLecturerId) {
            nextErrors.firstLecturerId = "Select a First Half lecturer first.";
        }
        if (form.secondLecturerId && form.secondLecturerId !== form.firstLecturerId && !form.semesterId) {
            nextErrors.semesterId = "Assign a semester to define the lecturer handover.";
        }
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) return;

        if (await save("course", { ...form, editing }, `Course ${form.code.toUpperCase()} saved.`)) {
            setForm(empty);
            setEditing(false);
        }
    }

    async function saveSemester(event) {
        event.preventDefault();
        const nextErrors = {};
        if (!term.name.trim()) nextErrors.termName = "Semester name not entered.";
        if (!term.startDate) nextErrors.startDate = "Start date not entered.";
        if (!term.endDate) nextErrors.endDate = "End date not entered.";
        else if (term.startDate && term.endDate < term.startDate) nextErrors.endDate = "End date must be after the start date.";
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) return;
        if (await save("semester", term, "Semester saved.")) setTerm(emptyTerm);
    }

    return (
        <>
            <section className="panel">
                <h2>{term.id ? "Edit semester" : "Add semester"}</h2>
                <form className="admin-fields" noValidate onSubmit={saveSemester}>
                    <Field label="Semester name" error={errors.termName}>
                        <input aria-invalid={Boolean(errors.termName)} value={term.name}
                               onChange={(event) => {
                                   setTerm({ ...term, name: event.target.value });
                                   setErrors((current) => ({ ...current, termName: "" }));
                               }} />
                    </Field>
                    <Field label="Start date" error={errors.startDate}>
                        <input type="date" aria-invalid={Boolean(errors.startDate)} value={term.startDate}
                               onChange={(event) => {
                                   setTerm({ ...term, startDate: event.target.value });
                                   setErrors((current) => ({ ...current, startDate: "" }));
                               }} />
                    </Field>
                    <Field label="End date" error={errors.endDate}>
                        <input type="date" min={term.startDate} aria-invalid={Boolean(errors.endDate)} value={term.endDate}
                               onChange={(event) => {
                                   setTerm({ ...term, endDate: event.target.value });
                                   setErrors((current) => ({ ...current, endDate: "" }));
                               }} />
                    </Field>
                    <div className="admin-actions">
                        <button disabled={busy}>Save semester</button>
                        {term.id && <button type="button" className="secondary" disabled={busy}
                                            onClick={() => setTerm(emptyTerm)}>Cancel edit</button>}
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
                <form className="admin-fields" noValidate onSubmit={submit}>
                    <Field label="Course code" error={errors.code}>
                        <input name="code" aria-invalid={Boolean(errors.code)} value={form.code}
                               onChange={(event) => updateForm("code", event.target.value)}
                               readOnly={editing} maxLength={32} />
                    </Field>
                    <Field label="Course name" error={errors.name}>
                        <input name="name" aria-invalid={Boolean(errors.name)} value={form.name}
                               onChange={(event) => updateForm("name", event.target.value)} maxLength={150} />
                    </Field>
                    <AdminSelect
                        label="School / Faculty"
                        options={schoolOptions}
                        value={form.school}
                        error={errors.school}
                        placeholder="Type or select a school..."
                        onChange={(school) => {
                            setForm((current) => {
                                const first = allLecturers.find((lecturer) => lecturer.id === current.firstLecturerId);
                                const second = allLecturers.find((lecturer) => lecturer.id === current.secondLecturerId);
                                return {
                                    ...current,
                                    school,
                                    firstLecturerId: first && (first.department === school || current.school === school)
                                        ? current.firstLecturerId : "",
                                    secondLecturerId: second && (second.department === school || current.school === school)
                                        ? current.secondLecturerId : "",
                                };
                            });
                            setErrors((current) => ({ ...current, school: "", firstLecturerId: "", secondLecturerId: "" }));
                        }}
                    />
                    <AdminSelect
                        label="First Half lecturer"
                        options={lecturerOptions}
                        value={form.firstLecturerId}
                        error={errors.firstLecturerId}
                        placeholder={form.school ? "Type to find a lecturer..." : "Select a school first"}
                        disabled={!form.school}
                        onChange={(firstLecturerId) => {
                            setForm((current) => ({
                                ...current,
                                firstLecturerId,
                                secondLecturerId: current.secondLecturerId === firstLecturerId ? "" : current.secondLecturerId,
                            }));
                            setErrors((current) => ({ ...current, firstLecturerId: "", secondLecturerId: "" }));
                        }}
                    />
                    <AdminSelect
                        label="Second Half lecturer (optional)"
                        options={lecturerOptions}
                        value={form.secondLecturerId}
                        error={errors.secondLecturerId}
                        placeholder="Same as First Half if left blank"
                        disabled={!form.school}
                        onChange={(secondLecturerId) => updateForm("secondLecturerId", secondLecturerId)}
                    />
                    <AdminSelect label="Semester" options={semesterOptions} value={form.semesterId}
                                 error={errors.semesterId}
                                 placeholder="Type to find a semester..."
                                 onChange={(semesterId) => updateForm("semesterId", semesterId)} />
                    <div className="admin-actions">
                        <button disabled={busy}>Save course</button>
                        {editing && (
                            <button type="button" className="secondary" onClick={() => { setForm(empty); setEditing(false); setErrors({}); }}>
                                Cancel edit
                            </button>
                        )}
                    </div>
                </form>
            </section>
            <section className="panel">
                <h2>Lecturer course assignments</h2>
                <form className="admin-fields" noValidate onSubmit={(event) => {
                    event.preventDefault();
                    if (!assignment.lecturerId) {
                        setErrors({ assignmentLecturer: "Select a lecturer." });
                        return;
                    }
                    save("lecturer-courses", assignment, "Lecturer assignments saved.");
                }}>
                    <AdminSelect label="Lecturer" options={lecturers.map((lecturer) => ({
                        value: lecturer.id,
                        label: `${lecturer.name} (${lecturer.idNumber})`,
                    }))} value={assignment.lecturerId} error={errors.assignmentLecturer}
                                 placeholder="Type to find a lecturer..."
                                 onChange={(lecturerId) => {
                                     setAssignment({
                                         lecturerId,
                                         codes: courses.filter((course) => course.lecturer_id === lecturerId)
                                             .map((course) => course.code),
                                     });
                                     setErrors({});
                                 }} />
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
                        <thead><tr><th>Code</th><th>Name</th><th>School</th><th>First Half</th><th>Second Half</th><th>Semester</th><th>Students</th><th>Action</th></tr></thead>
                        <tbody>
                        {courses.map((course) => (
                            <tr key={course.code}>
                                <td>{course.code}</td><td>{course.name}</td><td>{course.school || "—"}</td>
                                <td>{course.lecturer || "Unassigned"}</td>
                                <td>{course.lecturer_second_half || course.lecturer || "Unassigned"}</td>
                                <td>{semesters.find((semester) => semester.id === course.semesterId)?.name ?? "—"}</td>
                                <td>{course.students.length}</td>
                                <td><button type="button" className="secondary" disabled={busy} onClick={() => {
                                    setEditing(true);
                                    setForm({
                                        code: course.code,
                                        name: course.name,
                                        school: course.school || "",
                                        firstLecturerId: course.lecturer_id || "",
                                        secondLecturerId: course.lecturer_second_half_id &&
                                            course.lecturer_second_half_id !== course.lecturer_id
                                            ? course.lecturer_second_half_id : "",
                                        semesterId: course.semesterId || "",
                                    });
                                    setErrors({});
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
