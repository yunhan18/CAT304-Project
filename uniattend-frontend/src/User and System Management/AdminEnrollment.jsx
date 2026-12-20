import { useState } from "react";
import AdminSelect from "./AdminSelect";
import { Field } from "./FormElements";
import { downloadCSV, parseEnrollmentCSV } from "./enrollmentCsv";

export default function AdminEnrollment({ accounts, courses, busy, save, showError }) {
    const [code, setCode] = useState("");
    const [student, setStudent] = useState("");
    const [file, setFile] = useState(null);
    const [errors, setErrors] = useState({});
    const course = courses.find((item) => item.code === code);
    // Active students not yet on the selected course's roster.
    const available = accounts.filter((account) =>
        account.role === "student" && account.status === "Active" &&
        !course?.students.some((member) => member.student === account.id)
    );
    const courseOptions = courses.map((item) => ({ value: item.code, label: `${item.code} · ${item.name}` }));
    const studentOptions = available.map((account) => ({
        value: account.id,
        label: `${account.name} (${account.idNumber})`,
    }));

    const clearError = (name) => setErrors((current) => ({ ...current, [name]: "" }));

    async function enrollStudent(event) {
        event.preventDefault();
        const found = {};
        if (!code) found.course = "Course not selected.";
        if (!student) found.student = "Student not selected.";
        setErrors(found);
        if (Object.keys(found).length) return;
        if (await save("enrollment", { course: code, students: [student] }, "Student enrolled.")) setStudent("");
    }

    // Validates the whole CSV on the client first, then submits one request per course.
    async function importCSV(event) {
        event.preventDefault();
        if (!file) {
            setErrors({ file: "CSV file not selected." });
            return;
        }
        setErrors({});
        try {
            const { records, skippedRows } = parseEnrollmentCSV(await file.text());
            if (!records.length || skippedRows.length) {
                throw new Error("Check the CSV. Every row needs a matric number and at least one course code.");
            }

            // Group student ids by course code: Map<courseCode, Set<studentId>>.
            const batches = new Map();
            for (const { matric, courses: codes } of records) {
                const matches = accounts.filter((account) => account.role === "student" &&
                    account.status === "Active" && account.idNumber?.trim().toUpperCase() === matric);
                if (matches.length !== 1) throw new Error(`Expected one active student for ${matric}.`);
                for (const courseCode of codes) {
                    if (!courses.some((item) => item.code === courseCode)) throw new Error(`Unknown course: ${courseCode}.`);
                    const ids = batches.get(courseCode) ?? new Set();
                    ids.add(matches[0].id);
                    batches.set(courseCode, ids);
                }
            }
            // The API accepts at most 100 students per request.
            if ([...batches.values()].some((ids) => ids.size > 100)) {
                throw new Error("Import up to 100 students per course at a time.");
            }
            await save("enrollment-import", {
                batches: [...batches].map(([course, ids]) => ({ course, students: [...ids] })),
            }, ({ count }) => `Imported enrollments for ${count} course(s).`);
        } catch (error) {
            showError(error.message);
        }
    }

    return (
        <>
            <section className="panel">
                <h2>Course enrollment</h2>
                <form className="admin-fields" noValidate onSubmit={enrollStudent}>
                    <AdminSelect label="Course" options={courseOptions} value={code} error={errors.course}
                                 placeholder="Type to find a course..."
                                 onChange={(nextCode) => {
                                     setCode(nextCode);
                                     setStudent("");
                                     setErrors({});
                                 }} />
                    <AdminSelect label="Student" options={studentOptions} value={student} error={errors.student}
                                 placeholder={course ? "Type to find a student..." : "Select a course first"}
                                 disabled={!course}
                                 onChange={(nextStudent) => {
                                     setStudent(nextStudent);
                                     clearError("student");
                                 }} />
                    <button disabled={busy}>Enroll</button>
                </form>
                {course && (
                    <>
                        <h3>{course.code} roster</h3>
                        {course.students.length === 0 && <p>No students enrolled.</p>}
                        {course.students.map((member) => (
                            <div className="admin-roster-row" key={member.student}>
                                <span>{member.name} {accounts.find((account) => account.id === member.student)?.idNumber}</span>
                                <button type="button" className="secondary" disabled={busy} onClick={() => {
                                    if (window.confirm(`Remove ${member.name} from ${course.code}?`)) {
                                        save("enrollment", { course: code, students: [member.student], remove: true }, "Student removed from the roster.");
                                    }
                                }}>Remove</button>
                            </div>
                        ))}
                    </>
                )}
            </section>
            <section className="panel">
                <h2>Import enrollment CSV</h2>
                <button type="button" className="secondary" onClick={() => downloadCSV(
                    "enrollment-template.csv",
                    [["Matric", "Course 1", "Course 2"]],
                )}>Download CSV template</button>
                <p>Enter an existing matric number and at least one existing course code on each row.</p>
                <form className="admin-fields" noValidate onSubmit={importCSV}>
                    <Field label="CSV file" error={errors.file}>
                        <input type="file" accept=".csv,text/csv" aria-invalid={Boolean(errors.file)}
                               onChange={(event) => {
                                   setFile(event.target.files?.[0] ?? null);
                                   clearError("file");
                               }} />
                    </Field>
                    <button disabled={busy}>Import enrollments</button>
                </form>
            </section>
        </>
    );
}
