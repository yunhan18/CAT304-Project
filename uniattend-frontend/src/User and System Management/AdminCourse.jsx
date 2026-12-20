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
    const [term, setTerm] = useState(emptyTerm); // semester form; has an `id` while editing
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

    const clearError = (...names) =>
        setErrors((current) => ({ ...current, ...Object.fromEntries(names.map((name) => [name, ""])) }));

    function updateForm(name, value) {
        setForm((current) => ({ ...current, [name]: value }));
        clearError(name);
    }

    // Updates a semester field and clears the matching error key.
    function updateTerm(name, value, errorKey = name) {
        setTerm((current) => ({ ...current, [name]: value }));
        clearError(errorKey);
    }

    async function submit(event) {
        event.preventDefault();
        const found = {};
        if (!form.code.trim()) found.code = "Course code not entered.";
        if (!form.name.trim()) found.name = "Course name not entered.";
        if (!form.school) found.school = "Select the school providing this course.";
        if (form.secondLecturerId && !form.firstLecturerId) {
            found.firstLecturerId = "Select a First Half lecturer first.";
        }
        // A separate second-half lecturer needs a semester to know when the handover happens.
        if (form.secondLecturerId && form.secondLecturerId !== form.firstLecturerId && !form.semesterId) {
            found.semesterId = "Assign a semester to define the lecturer handover.";
        }
        setErrors(found);
        if (Object.keys(found).length) return;

        if (await save("course", { ...form, editing }, `Course ${form.code.toUpperCase()} saved.`)) {
            setForm(empty);
            setEditing(false);
        }
    }

    async function saveSemester(event) {
        event.preventDefault();
        const found = {};
        if (!term.name.trim()) found.termName = "Semester name not entered.";
        if (!term.startDate) found.startDate = "Start date not entered.";
        if (!term.endDate) found.endDate = "End date not entered.";
        else if (term.startDate && term.endDate < term.startDate) found.endDate = "End date must be on or after the start date.";
        setErrors(found);
        if (Object.keys(found).length) return;
        if (await save("semester", term, "Semester saved.")) setTerm(emptyTerm);
    }

    // Changing the school drops any selected lecturer who belongs to neither the new nor the
    // previously selected school (the latter keeps an existing assignment when re-selecting it).
    function changeSchool(school) {
        setForm((current) => {
            const keep = (lecturerId) => {
                const lecturer = allLecturers.find(({ id }) => id === lecturerId);
                return lecturer && (lecturer.department === school || current.school === school) ? lecturerId : "";
            };
            return {
                ...current,
                school,
                firstLecturerId: keep(current.firstLecturerId),
                secondLecturerId: keep(current.secondLecturerId),
            };
        });
        clearError("school", "firstLecturerId", "secondLecturerId");
    }

    // Loads a course into the form; a second lecturer equal to the first is shown as blank.
    function editCourse(course) {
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
    }

    return (
        <>
            <section className="panel">
                <h2>{term.id ? "Edit semester" : "Add semester"}</h2>
                <form className="admin-fields" noValidate onSubmit={saveSemester}>
                    <Field label="Semester name" error={errors.termName}>
                        <input aria-invalid={Boolean(errors.termName)} value={term.name}
                               onChange={(event) => updateTerm("name", event.target.value, "termName")} />
                    </Field>
                    <Field label="Start date" error={errors.startDate}>
                        <input type="date" aria-invalid={Boolean(errors.startDate)} value={term.startDate}
                               onChange={(event) => updateTerm("startDate", event.target.value)} />
                    </Field>
                    <Field label="End date" error={errors.endDate}>
                        <input type="date" min={term.startDate} aria-invalid={Boolean(errors.endDate)} value={term.endDate}
                               onChange={(event) => updateTerm("endDate", event.target.value)} />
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
                        onChange={changeSchool}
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
                                // The second half is optional; drop it if it now duplicates the first.
                                secondLecturerId: current.secondLecturerId === firstLecturerId ? "" : current.secondLecturerId,
                            }));
                            clearError("firstLecturerId", "secondLecturerId");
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
                                     // Pre-tick the courses this lecturer already teaches (first half).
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
                                <td><button type="button" className="secondary" disabled={busy} onClick={() => editCourse(course)}>Edit</button>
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
