import { useState } from "react";
import {
    Search,
    Pencil,
    Trash2,
    Save,
    X,
    Upload,
    Download,
    CheckCircle2,
    Clock3
} from "lucide-react";

import {
    PageHeading,
    PanelHeading,
    EmptyState
} from "../components/PortalUI";

import {
    downloadCSV,
    getCurrentSemester,
    parseEnrollmentCSV
} from "../utils/portal";

export default function AdminEnrollment({
    enrollments = [],
    semesters = [],
    clock,
    courses,
    accounts,
    onImportEnrollments,
    onSaveSingleEnrollment,
    onDeleteEnrollment
}) {
    const sortedSemesters = [...semesters].sort((a, b) =>
        String(a.startDate).localeCompare(String(b.startDate))
    );
    const defaultSemName =
        getCurrentSemester(sortedSemesters, clock?.dateKey)?.name ??
        "Sem 1 2026/2027";

    const [semester, setSemester] = useState(defaultSemName);
    const [importMode, setImportMode] = useState("merge");
    const [autoCreateCourses, setAutoCreateCourses] = useState(true);
    const [csvFileName, setCsvFileName] = useState("");
    const [parsedCSV, setParsedCSV] = useState(null);
    const [feedback, setFeedback] = useState(null);

    const [singleForm, setSingleForm] = useState({
        matric: "",
        coursesText: "",
        semester: defaultSemName
    });
    const [editingMatric, setEditingMatric] = useState(null);

    const [courseFilter, setCourseFilter] = useState("All");
    const [query, setQuery] = useState("");

    const existingCourseCodes = new Set(courses.map(c => c.code));
    const missingCoursesInCSV = parsedCSV
        ? parsedCSV.courseCodes.filter(code => !existingCourseCodes.has(code))
        : [];

    const studentAccountsByMatric = new Map(
        accounts
            .filter(acc => acc.role === "student" && acc.idNumber)
            .map(acc => [acc.idNumber.toUpperCase(), acc])
    );

    const sortedEnrollments = [...enrollments].sort((a, b) =>
        a.matric.localeCompare(b.matric)
    );

    const filteredEnrollments = sortedEnrollments.filter(item => {
        const matchesCourse =
            courseFilter === "All" || item.courses?.includes(courseFilter);
        const linkedStudent = studentAccountsByMatric.get(item.matric);
        const searchable = [
            item.matric,
            item.semester,
            linkedStudent?.name,
            linkedStudent?.email,
            ...(item.courses ?? [])
        ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

        return (
            matchesCourse &&
            searchable.includes(query.trim().toLowerCase())
        );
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
            const text = await file.text();
            const result = parseEnrollmentCSV(text);

            if (!result.records.length) {
                setCsvFileName(file.name);
                setParsedCSV(null);
                setFeedback({
                    success: false,
                    message:
                        "No valid enrollment rows found. Expected format: MATRIC,COURSE1,COURSE2,..."
                });
                return;
            }

            setCsvFileName(file.name);
            setParsedCSV(result);
        } catch {
            setFeedback({
                success: false,
                message: "Unable to read the selected CSV file."
            });
        }
    }

    function handleConfirmImport(event) {
        event.preventDefault();
        if (!parsedCSV?.records.length) {
            setFeedback({
                success: false,
                message: "Select a valid CSV file before importing."
            });
            return;
        }

        onImportEnrollments({
            records: parsedCSV.records,
            semester: semester.trim() || "Current Semester",
            mode: importMode,
            autoCreateCourses
        });

        const skippedNote = parsedCSV.skippedRows.length
            ? ` (${parsedCSV.skippedRows.length} invalid/empty row(s) skipped)`
            : "";

        setFeedback({
            success: true,
            message: `Imported enrollments for ${parsedCSV.records.length} student(s) across ${parsedCSV.courseCodes.length} course(s)${skippedNote}.`
        });
        setParsedCSV(null);
        setCsvFileName("");
    }

    function handleSingleSubmit(event) {
        event.preventDefault();
        const matric = singleForm.matric.trim().toUpperCase();
        const courseList = [
            ...new Set(
                singleForm.coursesText
                    .split(/[,;\s]+/)
                    .map(item => item.trim().toUpperCase())
                    .filter(Boolean)
            )
        ];

        if (!matric || !courseList.length) {
            setFeedback({
                success: false,
                message: "Enter a student matric number and at least one course code."
            });
            return;
        }

        onSaveSingleEnrollment({
            matric,
            courses: courseList,
            semester: singleForm.semester.trim() || "Current Semester",
            autoCreateCourses
        });

        setFeedback({
            success: true,
            message: `Saved course enrollment for ${matric}.`
        });
        setEditingMatric(null);
        setSingleForm(prev => ({
            ...prev,
            matric: "",
            coursesText: ""
        }));
    }

    function editEnrollmentRow(item) {
        setEditingMatric(item.matric);
        setSingleForm({
            matric: item.matric,
            coursesText: (item.courses ?? []).join(", "),
            semester: item.semester || semester
        });
        setFeedback(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function downloadSampleCSV() {
        downloadCSV("sample-semester-enrollments.csv", [
            ["23304739", "CMT321", "CAT304", "CST342"],
            ["23304740", "CPC353", "CAT304"],
            ["ST007", "CPC353", "CPC354", "CPC355", "CPC356"]
        ]);
    }

    return (
        <div className="page">
            <PageHeading
                title="Student enrollments"
                subtitle="Upload semester enrollment CSV files so students are automatically assigned to their courses upon sign-up."
            >
                <button
                    type="button"
                    className="secondary-button"
                    onClick={downloadSampleCSV}
                >
                    <Download size={18} />
                    Sample CSV
                </button>
            </PageHeading>

            {feedback && (
                <p
                    className={`feedback ${feedback.success ? "" : "error"}`}
                    role="status"
                >
                    {feedback.message}
                </p>
            )}

            <div className="two-column">
                <section className="panel">
                    <PanelHeading title="Upload semester CSV" />

                    <div className="csv-format-box">
                        <strong>Expected CSV format (one student per line):</strong>
                        <code>23304739,CMT321,CAT304,CST342</code>
                        <code>23304740,CPC353,CAT304</code>
                    </div>

                    <form className="announcement-form" onSubmit={handleConfirmImport}>
                        <div className="form-grid">
                            <label className="field">
                                <span>Semester session</span>
                                {sortedSemesters.length ? (
                                    <select
                                        value={
                                            sortedSemesters.some(
                                                s => s.name === semester
                                            )
                                                ? semester
                                                : sortedSemesters[0].name
                                        }
                                        onChange={e =>
                                            setSemester(e.target.value)
                                        }
                                        required
                                    >
                                        {sortedSemesters.map(sem => (
                                            <option
                                                key={sem.id}
                                                value={sem.name}
                                            >
                                                {sem.name}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        placeholder="e.g. Sem 1 2026/2027"
                                        value={semester}
                                        onChange={e =>
                                            setSemester(e.target.value)
                                        }
                                        required
                                    />
                                )}
                            </label>

                            <label className="field">
                                <span>Import mode</span>
                                <select
                                    value={importMode}
                                    onChange={e => setImportMode(e.target.value)}
                                >
                                    <option value="merge">
                                        Merge & update existing matrics
                                    </option>
                                    <option value="replace">
                                        Replace entire semester list
                                    </option>
                                </select>
                            </label>
                        </div>

                        <label className="field">
                            <span>CSV file</span>
                            <input
                                type="file"
                                accept=".csv,text/csv"
                                onChange={handleFileChange}
                            />
                        </label>

                        <label className="csv-checkbox-row">
                            <input
                                type="checkbox"
                                checked={autoCreateCourses}
                                onChange={e =>
                                    setAutoCreateCourses(e.target.checked)
                                }
                            />
                            <span>
                                Automatically create placeholder courses for new course codes in CSV
                            </span>
                        </label>

                        {parsedCSV && (
                            <div className="csv-preview-box">
                                <strong>
                                    Ready to import {csvFileName}:{" "}
                                    {parsedCSV.records.length} student(s),{" "}
                                    {parsedCSV.courseCodes.length} course(s)
                                </strong>

                                {missingCoursesInCSV.length > 0 && (
                                    <p className="muted">
                                        New course codes not yet in Courses:{" "}
                                        <strong>
                                            {missingCoursesInCSV.join(", ")}
                                        </strong>
                                        {autoCreateCourses
                                            ? " (will be created automatically)"
                                            : " (create them in Courses so students can view them)"}
                                    </p>
                                )}

                                <div className="csv-preview-list">
                                    {parsedCSV.records.slice(0, 5).map(row => (
                                        <div key={row.matric} className="csv-preview-row">
                                            <strong>{row.matric}</strong>
                                            <span>{row.courses.join(", ")}</span>
                                        </div>
                                    ))}
                                    {parsedCSV.records.length > 5 && (
                                        <p className="muted">
                                            + {parsedCSV.records.length - 5} more student(s)
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        <button
                            type="submit"
                            className="primary-button full-width"
                            disabled={!parsedCSV?.records.length}
                        >
                            <Upload size={18} />
                            Import CSV enrollments
                        </button>
                    </form>
                </section>

                <section className="panel">
                    <div className="panel-heading">
                        <h2>
                            {editingMatric
                                ? `Edit enrollment (${editingMatric})`
                                : "Add / update single student"}
                        </h2>
                        {editingMatric && (
                            <button
                                type="button"
                                className="icon-button"
                                aria-label="Cancel editing enrollment"
                                onClick={() => {
                                    setEditingMatric(null);
                                    setSingleForm({
                                        matric: "",
                                        coursesText: "",
                                        semester
                                    });
                                }}
                            >
                                <X size={18} />
                            </button>
                        )}
                    </div>

                    <p className="muted">
                        Manually add or adjust enrolled courses for an individual student matric number.
                    </p>

                    <form className="announcement-form" onSubmit={handleSingleSubmit}>
                        <label className="field">
                            <span>Matric / Student ID</span>
                            <input
                                placeholder="e.g. 23304739"
                                value={singleForm.matric}
                                disabled={Boolean(editingMatric)}
                                onChange={e =>
                                    setSingleForm(prev => ({
                                        ...prev,
                                        matric: e.target.value.toUpperCase()
                                    }))
                                }
                                required
                            />
                        </label>

                        <label className="field">
                            <span>Enrolled course codes (comma-separated)</span>
                            <input
                                placeholder="e.g. CMT321, CAT304, CST342"
                                value={singleForm.coursesText}
                                onChange={e =>
                                    setSingleForm(prev => ({
                                        ...prev,
                                        coursesText: e.target.value.toUpperCase()
                                    }))
                                }
                                required
                            />
                        </label>

                        <label className="field">
                            <span>Semester session</span>
                            {sortedSemesters.length ? (
                                <select
                                    value={
                                        sortedSemesters.some(
                                            s => s.name === singleForm.semester
                                        )
                                            ? singleForm.semester
                                            : sortedSemesters[0].name
                                    }
                                    onChange={e =>
                                        setSingleForm(prev => ({
                                            ...prev,
                                            semester: e.target.value
                                        }))
                                    }
                                    required
                                >
                                    {sortedSemesters.map(sem => (
                                        <option key={sem.id} value={sem.name}>
                                            {sem.name}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    placeholder="e.g. Sem 1 2026/2027"
                                    value={singleForm.semester}
                                    onChange={e =>
                                        setSingleForm(prev => ({
                                            ...prev,
                                            semester: e.target.value
                                        }))
                                    }
                                    required
                                />
                            )}
                        </label>

                        <button type="submit" className="primary-button full-width">
                            <Save size={18} />
                            {editingMatric ? "Update enrollment" : "Save student enrollment"}
                        </button>
                    </form>
                </section>
            </div>

            <section className="panel">
                <div className="toolbar">
                    <h2>Enrolled student roster ({enrollments.length})</h2>

                    <div className="button-group">
                        <select
                            className="attendance-select"
                            aria-label="Filter by course"
                            value={courseFilter}
                            onChange={e => setCourseFilter(e.target.value)}
                        >
                            <option value="All">All courses</option>
                            {[...courses]
                                .sort((a, b) => a.code.localeCompare(b.code))
                                .map(course => (
                                    <option key={course.code} value={course.code}>
                                        {course.code} — {course.name}
                                    </option>
                                ))}
                        </select>

                        <label className="search-field">
                            <Search size={18} />
                            <input
                                placeholder="Search matric, student, or course"
                                aria-label="Search enrollments"
                                value={query}
                                onChange={e => setQuery(e.target.value)}
                            />
                        </label>
                    </div>
                </div>

                <div className="table-scroll">
                    <table className="data-table">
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
                            {filteredEnrollments.map(item => {
                                const linkedStudent = studentAccountsByMatric.get(
                                    item.matric
                                );

                                return (
                                    <tr key={item.matric}>
                                        <td>
                                            <strong>{item.matric}</strong>
                                        </td>
                                        <td>
                                            {linkedStudent ? (
                                                <div>
                                                    <strong>
                                                        {linkedStudent.name}
                                                    </strong>
                                                    <p className="muted">
                                                        {linkedStudent.email}
                                                    </p>
                                                    <span className="status present">
                                                        <CheckCircle2 size={14} />
                                                        Registered
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="status not-marked">
                                                    <Clock3 size={14} />
                                                    Awaiting sign-up
                                                </span>
                                            )}
                                        </td>
                                        <td>
                                            <div className="tag-list">
                                                {(item.courses ?? []).map(code => (
                                                    <span
                                                        key={code}
                                                        className="course-pill"
                                                    >
                                                        {code}
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td>{item.semester || "—"}</td>
                                        <td>
                                            <div className="button-group">
                                                <button
                                                    type="button"
                                                    className="secondary-button"
                                                    onClick={() =>
                                                        editEnrollmentRow(item)
                                                    }
                                                >
                                                    <Pencil size={16} />
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    className="icon-button danger-icon-button"
                                                    aria-label={`Remove enrollment for ${item.matric}`}
                                                    title={`Remove ${item.matric}`}
                                                    onClick={() => {
                                                        onDeleteEnrollment(
                                                            item.matric
                                                        );
                                                        setFeedback({
                                                            success: true,
                                                            message: `Removed enrollment record for ${item.matric}.`
                                                        });
                                                    }}
                                                >
                                                    <Trash2 size={16} />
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
                    <EmptyState message="No matching enrollment records. Upload a semester CSV above to enroll students." />
                )}
            </section>
        </div>
    );
}

export { AdminEnrollment, AdminEnrollment as AdminEnrollments };
