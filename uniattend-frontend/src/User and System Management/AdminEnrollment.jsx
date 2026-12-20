import { useState } from "react";
import {
    CheckCircle2,
    Clock3,
    Download,
    Pencil,
    Save,
    Search,
    Trash2,
    Upload,
    X,
} from "lucide-react";
import AdminSelect from "./AdminSelect";
import { Field } from "./FormElements";
import { campusDate } from "./campusTime";
import { downloadCSV, parseEnrollmentCSV } from "./enrollmentCsv";

// Picks the semester active today, else the latest started semester, else the first available.
function defaultSemesterName(sortedSemesters, today) {
    const active =
        sortedSemesters.find((sem) => sem.startDate <= today && today <= sem.endDate) ??
        sortedSemesters.filter((sem) => sem.startDate <= today).at(-1) ??
        sortedSemesters[0];
    return active?.name ?? "Sem 1 2026/2027";
}

function SemesterInput({ semesters, value, onChange }) {
    if (!semesters.length) {
        return (
            <Field label="Semester session">
                <input
                    placeholder="e.g. Sem 1 2026/2027"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    required
                />
            </Field>
        );
    }

    const selected = semesters.some((sem) => sem.name === value) ? value : semesters[0].name;
    return (
        <Field label="Semester session">
            <select value={selected} onChange={(event) => onChange(event.target.value)} required>
                {semesters.map((sem) => (
                    <option key={sem.id} value={sem.name}>{sem.name}</option>
                ))}
            </select>
        </Field>
    );
}

export default function AdminEnrollment({
    enrollments = [],
    semesters = [],
    courses = [],
    accounts = [],
    busy,
    save,
}) {
    const sortedSemesters = [...semesters].sort((a, b) =>
        String(a.startDate).localeCompare(String(b.startDate)),
    );
    const defaultSemName = defaultSemesterName(sortedSemesters, campusDate());

    const [semester, setSemester] = useState(defaultSemName);
    const [importMode, setImportMode] = useState("merge");
    const [autoCreateCourses, setAutoCreateCourses] = useState(true);
    const [csvFileName, setCsvFileName] = useState("");
    const [parsedCSV, setParsedCSV] = useState(null);
    const [fileKey, setFileKey] = useState(0); // bumped to clear the file input after import
    const [feedback, setFeedback] = useState(null);

    const [singleForm, setSingleForm] = useState({
        matric: "",
        coursesText: "",
        semester: defaultSemName,
    });
    const [editingMatric, setEditingMatric] = useState(null);

    const [courseFilter, setCourseFilter] = useState("All");
    const [query, setQuery] = useState("");

    const resolveSemester = (value) => {
        if (!sortedSemesters.length) return value.trim() || "Current Semester";
        return sortedSemesters.some((sem) => sem.name === value) ? value : sortedSemesters[0].name;
    };

    const existingCourseCodes = new Set(courses.map((course) => course.code));
    const missingCoursesInCSV = parsedCSV
        ? parsedCSV.courseCodes.filter((code) => !existingCourseCodes.has(code))
        : [];

    // Lookup registered student accounts by uppercase matric number.
    const studentAccountsByMatric = new Map(
        accounts
            .filter((account) => account.role === "student" && account.idNumber)
            .map((account) => [account.idNumber.trim().toUpperCase(), account]),
    );
    const studentOptions = accounts
        .filter((account) => account.role === "student" && account.status === "Active" && account.idNumber)
        .map((account) => ({
            value: account.idNumber.trim().toUpperCase(),
            label: `${account.name} (${account.idNumber.trim().toUpperCase()})`,
        }));
    const enrollmentByMatric = new Map(enrollments.map((item) => [item.matric, item]));

    const sortedEnrollments = [...enrollments].sort((a, b) => a.matric.localeCompare(b.matric));
    const needle = query.trim().toLowerCase();
    const filteredEnrollments = sortedEnrollments.filter((item) => {
        const matchesCourse = courseFilter === "All" || item.courses?.includes(courseFilter);
        const linkedStudent = studentAccountsByMatric.get(item.matric);
        const searchable = [
            item.matric,
            item.semester,
            linkedStudent?.name,
            linkedStudent?.email,
            ...(item.courses ?? []),
        ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

        return matchesCourse && searchable.includes(needle);
    });

    async function handleFileChange(event) {
        const file = event.target.files?.[0];
        setFeedback(null);

        if (!file) {
            setCsvFileName("");
            setParsedCSV(null);
            return;
        }

        try {
            const result = parseEnrollmentCSV(await file.text());
            if (!result.records.length) {
                setCsvFileName(file.name);
                setParsedCSV(null);
                setFeedback({
                    success: false,
                    message: "No valid enrollment rows found. Expected format: MATRIC,COURSE1,COURSE2,...",
                });
                return;
            }
            setCsvFileName(file.name);
            setParsedCSV(result);
        } catch {
            setFeedback({
                success: false,
                message: "Unable to read the selected CSV file.",
            });
        }
    }

    // Sends parsed CSV rows to the backend; database syncing runs inside a server transaction.
    async function handleConfirmImport(event) {
        event.preventDefault();
        setFeedback(null);
        if (!parsedCSV?.records.length) {
            setFeedback({ success: false, message: "Select a valid CSV file before importing." });
            return;
        }

        const activeSemester = resolveSemester(semester);
        if (
            importMode === "replace" &&
            !window.confirm(`Replace the entire enrollment list for ${activeSemester}? Students not in this CSV will be removed.`)
        ) {
            return;
        }

        const skippedNote = parsedCSV.skippedRows.length
            ? ` (${parsedCSV.skippedRows.length} invalid/empty row(s) skipped)`
            : "";
        const successMessage = ({ studentCount, courseCount }) =>
            `Imported enrollments for ${studentCount} student(s) across ${courseCount} course(s)${skippedNote}.`;

        const ok = await save(
            "enrollments/import",
            {
                records: parsedCSV.records,
                semester: activeSemester,
                mode: importMode,
                autoCreateCourses,
            },
            successMessage,
        );
        if (ok) {
            setFeedback({
                success: true,
                message: `Imported enrollments for ${parsedCSV.records.length} student(s) across ${parsedCSV.courseCodes.length} course(s)${skippedNote}.`,
            });
            setParsedCSV(null);
            setCsvFileName("");
            setFileKey((key) => key + 1);
        }
    }

    // Saves one student's enrollment via the backend (works for both registered and awaiting-signup matrics).
    async function handleSingleSubmit(event) {
        event.preventDefault();
        setFeedback(null);
        const matric = singleForm.matric.trim().toUpperCase();
        const courseList = [
            ...new Set(
                singleForm.coursesText
                    .split(/[,;\s]+/)
                    .map((item) => item.trim().toUpperCase())
                    .filter(Boolean),
            ),
        ];

        if (!matric || !courseList.length) {
            setFeedback({
                success: false,
                message: "Enter a student matric number and at least one course code.",
            });
            return;
        }

        const ok = await save(
            "enrollments/save",
            {
                matric,
                courses: courseList,
                semester: resolveSemester(singleForm.semester),
                autoCreateCourses,
            },
            `Saved course enrollment for ${matric}.`,
        );
        if (ok) {
            setFeedback({ success: true, message: `Saved course enrollment for ${matric}.` });
            setEditingMatric(null);
            setSingleForm((prev) => ({ ...prev, matric: "", coursesText: "" }));
        }
    }

    // Picking a registered student from the dropdown fills their matric and any existing courses.
    function handleSelectStudent(nextMatric) {
        const existing = nextMatric ? enrollmentByMatric.get(nextMatric) : null;
        setSingleForm((prev) => ({
            ...prev,
            matric: nextMatric,
            coursesText: existing ? (existing.courses ?? []).join(", ") : prev.coursesText,
            semester: existing?.semester || prev.semester,
        }));
        setFeedback(null);
    }

    function editEnrollmentRow(item) {
        setEditingMatric(item.matric);
        setSingleForm({
            matric: item.matric,
            coursesText: (item.courses ?? []).join(", "),
            semester: item.semester || resolveSemester(semester),
        });
        setFeedback(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    async function handleDeleteRow(matric) {
        if (!window.confirm(`Remove enrollment record for ${matric}?`)) return;
        const ok = await save(
            "enrollments/delete",
            { matric },
            `Removed enrollment record for ${matric}.`,
        );
        if (ok) {
            if (editingMatric === matric) {
                setEditingMatric(null);
                setSingleForm({ matric: "", coursesText: "", semester: resolveSemester(semester) });
            }
            setFeedback({ success: true, message: `Removed enrollment record for ${matric}.` });
        }
    }

    function downloadSampleCSV() {
        downloadCSV("sample-semester-enrollments.csv", [
            ["23304739", "CMT321", "CAT304", "CST342"],
            ["23304740", "CPC353", "CAT304"],
            ["ST007", "CPC353", "CPC354", "CPC355", "CPC356"],
        ]);
    }

    return (
        <>
            <div className="section-heading admin-page-heading">
                <div>
                    <h2>Student enrollments</h2>
                    <p>Upload semester enrollment CSV files so students are automatically assigned to their courses upon sign-up.</p>
                </div>
                <button type="button" className="secondary" onClick={downloadSampleCSV}>
                    <Download size={18} aria-hidden="true" /> Sample CSV
                </button>
            </div>

            {feedback && (
                <p
                    className={`admin-feedback${feedback.success ? "" : " is-error"}`}
                    role={feedback.success ? "status" : "alert"}
                >
                    {feedback.message}
                </p>
            )}

            <div className="admin-two-column">
                <section className="panel">
                    <h2>Upload semester CSV</h2>

                    <div className="csv-format-box">
                        <strong>Expected CSV format (one student per line):</strong>
                        <code>23304739,CMT321,CAT304,CST342</code>
                        <code>23304740,CPC353,CAT304</code>
                    </div>

                    <form className="admin-form" onSubmit={handleConfirmImport}>
                        <div className="admin-fields">
                            <SemesterInput
                                semesters={sortedSemesters}
                                value={semester}
                                onChange={setSemester}
                            />
                            <Field label="Import mode">
                                <select
                                    value={importMode}
                                    onChange={(event) => setImportMode(event.target.value)}
                                >
                                    <option value="merge">Merge &amp; update existing matrics</option>
                                    <option value="replace">Replace entire semester list</option>
                                </select>
                            </Field>
                        </div>

                        <Field label="CSV file">
                            <input
                                key={fileKey}
                                type="file"
                                accept=".csv,text/csv"
                                onChange={handleFileChange}
                            />
                        </Field>

                        <label className="admin-checkbox-row">
                            <input
                                type="checkbox"
                                checked={autoCreateCourses}
                                onChange={(event) => setAutoCreateCourses(event.target.checked)}
                            />
                            <span>Automatically create placeholder courses for new course codes in CSV</span>
                        </label>

                        {parsedCSV && (
                            <div className="csv-preview-box">
                                <strong>
                                    Ready to import {csvFileName}: {parsedCSV.records.length} student(s),{" "}
                                    {parsedCSV.courseCodes.length} course(s)
                                </strong>

                                {missingCoursesInCSV.length > 0 && (
                                    <p>
                                        New course codes not yet in Courses:{" "}
                                        <strong>{missingCoursesInCSV.join(", ")}</strong>
                                        {autoCreateCourses
                                            ? " (will be created automatically)"
                                            : " (create them in Courses so students can view them)"}
                                    </p>
                                )}

                                {parsedCSV.skippedRows.length > 0 && (
                                    <p>
                                        {parsedCSV.skippedRows.length} invalid row(s) skipped (line{" "}
                                        {parsedCSV.skippedRows.slice(0, 10).join(", ")}
                                        {parsedCSV.skippedRows.length > 10 ? "…" : ""}).
                                    </p>
                                )}

                                <div className="csv-preview-list">
                                    {parsedCSV.records.slice(0, 5).map((row) => (
                                        <div key={row.matric} className="csv-preview-row">
                                            <strong>{row.matric}</strong>
                                            <span>{row.courses.join(", ")}</span>
                                        </div>
                                    ))}
                                    {parsedCSV.records.length > 5 && (
                                        <p>+ {parsedCSV.records.length - 5} more student(s)</p>
                                    )}
                                </div>
                            </div>
                        )}

                        <button
                            type="submit"
                            className="admin-full-btn"
                            disabled={busy || !parsedCSV?.records.length}
                        >
                            <Upload size={18} aria-hidden="true" /> Import CSV enrollments
                        </button>
                    </form>
                </section>

                <section className="panel">
                    <div className="section-heading admin-panel-heading">
                        <h2>
                            {editingMatric
                                ? `Edit enrollment (${editingMatric})`
                                : "Add / update single student"}
                        </h2>
                        {editingMatric && (
                            <button
                                type="button"
                                className="secondary admin-icon-btn"
                                aria-label="Cancel editing enrollment"
                                onClick={() => {
                                    setEditingMatric(null);
                                    setSingleForm({
                                        matric: "",
                                        coursesText: "",
                                        semester: resolveSemester(semester),
                                    });
                                }}
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        )}
                    </div>

                    <p>Manually add or adjust enrolled courses for an individual student matric number.</p>

                    <form className="admin-form" onSubmit={handleSingleSubmit}>
                        {!editingMatric && (
                            <AdminSelect
                                label="Select registered student (optional)"
                                options={studentOptions}
                                value={studentOptions.some((opt) => opt.value === singleForm.matric) ? singleForm.matric : ""}
                                placeholder="Type to find a student..."
                                onChange={handleSelectStudent}
                            />
                        )}

                        <Field label="Matric / Student ID">
                            <input
                                placeholder="e.g. 23304739"
                                value={singleForm.matric}
                                disabled={Boolean(editingMatric)}
                                onChange={(event) =>
                                    setSingleForm((prev) => ({
                                        ...prev,
                                        matric: event.target.value.toUpperCase(),
                                    }))
                                }
                                required
                            />
                        </Field>

                        <Field label="Enrolled course codes (comma-separated)">
                            <input
                                placeholder="e.g. CMT321, CAT304, CST342"
                                value={singleForm.coursesText}
                                onChange={(event) =>
                                    setSingleForm((prev) => ({
                                        ...prev,
                                        coursesText: event.target.value.toUpperCase(),
                                    }))
                                }
                                required
                            />
                        </Field>

                        <SemesterInput
                            semesters={sortedSemesters}
                            value={singleForm.semester}
                            onChange={(nextSem) =>
                                setSingleForm((prev) => ({ ...prev, semester: nextSem }))
                            }
                        />

                        <button type="submit" className="admin-full-btn" disabled={busy}>
                            <Save size={18} aria-hidden="true" />{" "}
                            {editingMatric ? "Update enrollment" : "Save student enrollment"}
                        </button>
                    </form>
                </section>
            </div>

            <section className="panel">
                <div className="admin-toolbar">
                    <h2>Enrolled student roster ({enrollments.length})</h2>

                    <div className="admin-toolbar-controls">
                        <select
                            aria-label="Filter by course"
                            value={courseFilter}
                            onChange={(event) => setCourseFilter(event.target.value)}
                        >
                            <option value="All">All courses</option>
                            {[...courses]
                                .sort((a, b) => a.code.localeCompare(b.code))
                                .map((course) => (
                                    <option key={course.code} value={course.code}>
                                        {course.code} — {course.name}
                                    </option>
                                ))}
                        </select>

                        <label className="admin-search">
                            <Search size={18} aria-hidden="true" />
                            <input
                                type="search"
                                placeholder="Search matric, student, or course"
                                aria-label="Search enrollments"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                            />
                        </label>
                    </div>
                </div>

                <div className="admin-table">
                    <table>
                        <thead>
                            <tr>
                                <th>Matric number</th>
                                <th>Student account</th>
                                <th>Enrolled courses</th>
                                <th>Semester</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredEnrollments.map((item) => {
                                const linkedStudent = studentAccountsByMatric.get(item.matric);
                                return (
                                    <tr key={item.matric}>
                                        <td><strong>{item.matric}</strong></td>
                                        <td>
                                            {linkedStudent ? (
                                                <div className="admin-student-cell">
                                                    <strong>{linkedStudent.name}</strong>
                                                    <p>{linkedStudent.email}</p>
                                                    {linkedStudent.status === "Active" ? (
                                                        <span className="badge present admin-status-pill">
                                                            <CheckCircle2 size={14} aria-hidden="true" /> Registered
                                                        </span>
                                                    ) : (
                                                        <span className="badge absent admin-status-pill">
                                                            Suspended
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="badge not-marked admin-status-pill">
                                                    <Clock3 size={14} aria-hidden="true" /> Awaiting sign-up
                                                </span>
                                            )}
                                        </td>
                                        <td>
                                            <div className="tag-list">
                                                {(item.courses ?? []).map((code) => (
                                                    <span key={code} className="course-pill">{code}</span>
                                                ))}
                                            </div>
                                        </td>
                                        <td>{item.semester || "—"}</td>
                                        <td>
                                            <div className="admin-actions">
                                                <button
                                                    type="button"
                                                    className="secondary"
                                                    disabled={busy}
                                                    onClick={() => editEnrollmentRow(item)}
                                                >
                                                    <Pencil size={16} aria-hidden="true" /> Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    className="secondary admin-icon-btn danger-icon-button"
                                                    aria-label={`Remove enrollment for ${item.matric}`}
                                                    title={`Remove ${item.matric}`}
                                                    disabled={busy}
                                                    onClick={() => handleDeleteRow(item.matric)}
                                                >
                                                    <Trash2 size={16} aria-hidden="true" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {!filteredEnrollments.length && (
                    <p className="admin-empty-state">
                        No matching enrollment records. Upload a semester CSV above to enroll students.
                    </p>
                )}
            </section>
        </>
    );
}

export { AdminEnrollment, AdminEnrollment as AdminEnrollments };
