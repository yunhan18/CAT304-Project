import { useState } from "react";
import { Field } from "./FormElements";
import { downloadCSV, parseEnrollmentCSV } from "./portal";

export default function AdminEnrollment({ accounts, courses, busy, save, showError }) {
    const [code, setCode] = useState("");
    const [student, setStudent] = useState("");
    const [file, setFile] = useState(null);
    const course = courses.find((item) => item.code === code);
    const available = accounts.filter((account) =>
        account.role === "student" && account.status === "Active" &&
        !course?.students.some((member) => member.student === account.id)
    );

    async function importCSV(event) {
        event.preventDefault();
        try {
            const { records, skippedRows } = parseEnrollmentCSV(await file.text());
            if (!records.length || skippedRows.length) {
                throw new Error("Check the CSV. Every row needs a matric number and at least one course code.");
            }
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
                <form className="admin-fields" onSubmit={async (event) => {
                    event.preventDefault();
                    if (await save("enrollment", { course: code, students: [student] }, "Student enrolled.")) setStudent("");
                }}>
                    <Field label="Course">
                        <select required value={code} onChange={(event) => { setCode(event.target.value); setStudent(""); }}>
                            <option value="">Select a course</option>
                            {courses.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.name}</option>)}
                        </select>
                    </Field>
                    <Field label="Student">
                        <select required value={student} disabled={!course} onChange={(event) => setStudent(event.target.value)}>
                            <option value="">Select a student</option>
                            {available.map((account) => <option key={account.id} value={account.id}>{account.name} ({account.idNumber})</option>)}
                        </select>
                    </Field>
                    <button disabled={busy || !student || !course}>Enroll</button>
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
                    "sample-enrollments.csv",
                    [["Matric", "Course 1", "Course 2"], ["123456", "CPC353", "CPC354"]],
                )}>Download CSV template</button>
                <p>Example row: <code>123456,CPC353,CPC354</code>. Each matric number and course must already exist.</p>
                <form className="admin-fields" onSubmit={importCSV}>
                    <Field label="CSV file">
                        <input type="file" accept=".csv,text/csv" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
                    </Field>
                    <button disabled={busy || !file}>Import enrollments</button>
                </form>
            </section>
        </>
    );
}
