import { useRef, useState } from "react";
import {
    Search,
    Plus,
    Pencil,
    Trash2,
    Save,
    X,
    ArrowRight,
    CheckCircle2
} from "lucide-react";

import {
    PageHeading,
    PanelHeading,
    EmptyState
} from "../components/PortalUI";

import {
    COURSE_ACCENTS,
    formatDate,
    getAccountCourses,
    getCurrentSemester,
    getEffectiveCourseSemesterName
} from "../utils/portal";

function emptySemesterForm() {
    return {
        name: "",
        startDate: "",
        endDate: ""
    };
}

function emptyCourseForm(defaultSemester = "") {
    return {
        code: "",
        name: "",
        semester: defaultSemester,
        accent: "purple",
        lecturerId: ""
    };
}

export default function AdminCourse({
    courses,
    semesters = [],
    clock,
    accounts,
    enrollments = [],
    timetable = [],
    onSaveSemester,
    onDeleteSemester,
    onSaveCourse,
    onDeleteCourse,
    onAssignLecturerCourse,
    onSetLecturerCourses,
    onManageCourseSlots
}) {
    const semesterSectionRef = useRef(null);

    const sortedSemesters = [...semesters].sort((a, b) =>
        String(a.startDate).localeCompare(String(b.startDate))
    );
    const currentSemester = getCurrentSemester(
        sortedSemesters,
        clock?.dateKey
    );

    const [selectedSemester, setSelectedSemester] = useState(null);
    const activeSemesterFilter =
        selectedSemester ?? currentSemester?.name ?? "All";

    const [showSemesterForm, setShowSemesterForm] = useState(false);
    const [editingSemesterId, setEditingSemesterId] = useState(null);
    const [semesterForm, setSemesterForm] = useState(emptySemesterForm);
    const [semesterFeedback, setSemesterFeedback] = useState(null);

    const [showForm, setShowForm] = useState(false);
    const [editingCode, setEditingCode] = useState(null);
    const [form, setForm] = useState(() =>
        emptyCourseForm(currentSemester?.name ?? "")
    );
    const [query, setQuery] = useState("");
    const [feedback, setFeedback] = useState(null);
    const [managingLecturerId, setManagingLecturerId] = useState(null);
    const [selectedLecturerCodes, setSelectedLecturerCodes] = useState([]);

    const lecturers = accounts.filter(
        acc => acc.role === "lecturer" && acc.status === "Active"
    );

    const sortedCourses = [...courses].sort((a, b) =>
        a.code.localeCompare(b.code)
    );

    const filteredCourses = sortedCourses.filter(course => {
        const courseSemName = getEffectiveCourseSemesterName(
            course,
            sortedSemesters,
            clock?.dateKey
        );
        const matchesSemester =
            activeSemesterFilter === "All" ||
            courseSemName === activeSemesterFilter;

        const searchable = `${course.code} ${course.name} ${courseSemName} ${course.lecturer ?? ""}`.toLowerCase();
        return (
            matchesSemester &&
            searchable.includes(query.trim().toLowerCase())
        );
    });

    function openCreateForm() {
        const defaultSem =
            activeSemesterFilter !== "All"
                ? activeSemesterFilter
                : (currentSemester?.name ?? sortedSemesters[0]?.name ?? "");
        setEditingCode(null);
        setForm(emptyCourseForm(defaultSem));
        setFeedback(null);
        setShowForm(true);
    }

    function openEditForm(course) {
        const matchedLecturer = lecturers.find(
            lec =>
                (course.lecturerId && lec.id === course.lecturerId) ||
                (!course.lecturerId && lec.name === course.lecturer)
        );
        const courseSemName = getEffectiveCourseSemesterName(
            course,
            sortedSemesters,
            clock?.dateKey
        );

        setEditingCode(course.code);
        setForm({
            code: course.code,
            name: course.name,
            semester: courseSemName,
            accent: course.accent ?? "purple",
            lecturerId: matchedLecturer?.id ?? ""
        });
        setFeedback(null);
        setShowForm(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function handleCourseSubmit(event) {
        event.preventDefault();
        const fallbackSem =
            form.semester ||
            (activeSemesterFilter !== "All"
                ? activeSemesterFilter
                : (currentSemester?.name ?? sortedSemesters[0]?.name ?? ""));
        const error = onSaveCourse(
            { ...form, semester: fallbackSem },
            editingCode
        );
        if (error) {
            setFeedback({ success: false, message: error });
            return;
        }

        setFeedback({
            success: true,
            message: editingCode
                ? `Course ${editingCode} updated successfully.`
                : `Course ${form.code.trim().toUpperCase()} created successfully.`
        });
        setShowForm(false);
        setEditingCode(null);
        setForm(emptyCourseForm(fallbackSem));
    }

    function handleDelete(code) {
        onDeleteCourse(code);
        if (editingCode === code) {
            setShowForm(false);
            setEditingCode(null);
        }
        setFeedback({
            success: true,
            message: `Course ${code} removed.`
        });
    }

    function startManagingLecturer(lecturer) {
        const assigned = getAccountCourses(lecturer, enrollments, courses);
        setManagingLecturerId(lecturer.id);
        setSelectedLecturerCodes(assigned);
        setFeedback(null);
    }

    function toggleLecturerCourseSelection(code) {
        setSelectedLecturerCodes(prev =>
            prev.includes(code)
                ? prev.filter(item => item !== code)
                : [...prev, code]
        );
    }

    function saveLecturerAssignments(lecturer) {
        onSetLecturerCourses(lecturer.id, selectedLecturerCodes);
        setManagingLecturerId(null);
        setFeedback({
            success: true,
            message: `Updated course assignments for ${lecturer.name}.`
        });
    }

    function openCreateSemester() {
        setEditingSemesterId(null);
        setSemesterForm(emptySemesterForm());
        setSemesterFeedback(null);
        setShowSemesterForm(true);
        requestAnimationFrame(() => {
            semesterSectionRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        });
    }

    function openEditSemester(sem) {
        setEditingSemesterId(sem.id);
        setSemesterForm({
            name: sem.name,
            startDate: sem.startDate,
            endDate: sem.endDate
        });
        setSemesterFeedback(null);
        setShowSemesterForm(true);
        requestAnimationFrame(() => {
            semesterSectionRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        });
    }

    function handleSemesterSubmit(event) {
        event.preventDefault();
        if (!onSaveSemester) return;

        const error = onSaveSemester(semesterForm, editingSemesterId);
        if (error) {
            setSemesterFeedback({ success: false, message: error });
            return;
        }

        const trimmedName = semesterForm.name.trim();
        setSemesterFeedback({
            success: true,
            message: editingSemesterId
                ? `Semester "${trimmedName}" updated.`
                : `Semester "${trimmedName}" created.`
        });
        setShowSemesterForm(false);
        setEditingSemesterId(null);
        setSemesterForm(emptySemesterForm());
    }

    return (
        <div className="page">
            <PageHeading
                title="Courses & semesters"
                subtitle="Manage courses by semester, lecturer assignments, and academic semester dates."
            >
                <button
                    type="button"
                    className="primary-button"
                    onClick={openCreateForm}
                >
                    <Plus size={19} />
                    Create course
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

            {showForm && (
                <section className="panel class-config-panel">
                    <div className="panel-heading">
                        <h2>
                            {editingCode
                                ? `Edit course ${editingCode}`
                                : "Create a new course"}
                        </h2>
                        <button
                            type="button"
                            className="icon-button"
                            onClick={() => setShowForm(false)}
                            aria-label="Close course form"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    <form className="class-config-form" onSubmit={handleCourseSubmit}>
                        <div className="form-grid">
                            <label className="field">
                                <span>Course code</span>
                                <input
                                    placeholder="e.g. CAT304"
                                    value={form.code}
                                    disabled={Boolean(editingCode)}
                                    onChange={e =>
                                        setForm(prev => ({
                                            ...prev,
                                            code: e.target.value.toUpperCase()
                                        }))
                                    }
                                    required
                                />
                            </label>

                            <label className="field">
                                <span>Course name</span>
                                <input
                                    placeholder="e.g. Software Development Project"
                                    value={form.name}
                                    onChange={e =>
                                        setForm(prev => ({
                                            ...prev,
                                            name: e.target.value
                                        }))
                                    }
                                    required
                                />
                            </label>

                            <label className="field">
                                <span>Semester session</span>
                                <select
                                    value={
                                        sortedSemesters.some(
                                            sem => sem.name === form.semester
                                        )
                                            ? form.semester
                                            : (currentSemester?.name ??
                                                sortedSemesters[0]?.name ??
                                                "")
                                    }
                                    onChange={e =>
                                        setForm(prev => ({
                                            ...prev,
                                            semester: e.target.value
                                        }))
                                    }
                                    required
                                >
                                    {sortedSemesters.map(sem => (
                                        <option key={sem.id} value={sem.name}>
                                            {sem.name} ({formatDate(sem.startDate)} –{" "}
                                            {formatDate(sem.endDate)})
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="field">
                                <span>Assigned lecturer</span>
                                <select
                                    value={form.lecturerId}
                                    onChange={e =>
                                        setForm(prev => ({
                                            ...prev,
                                            lecturerId: e.target.value
                                        }))
                                    }
                                >
                                    <option value="">Unassigned</option>
                                    {lecturers.map(lecturer => (
                                        <option key={lecturer.id} value={lecturer.id}>
                                            {lecturer.name} ({lecturer.idNumber})
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="field span-two">
                                <span>Colour theme</span>
                                <select
                                    value={form.accent}
                                    onChange={e =>
                                        setForm(prev => ({
                                            ...prev,
                                            accent: e.target.value
                                        }))
                                    }
                                >
                                    {COURSE_ACCENTS.map(accent => (
                                        <option key={accent} value={accent}>
                                            {accent.charAt(0).toUpperCase() + accent.slice(1)}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        <div className="button-group">
                            <button type="submit" className="primary-button">
                                <Save size={18} />
                                {editingCode ? "Save changes" : "Create course"}
                            </button>
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={() => setShowForm(false)}
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                </section>
            )}

            <section className="panel">
                <div className="toolbar">
                    <h2>
                        Courses ({filteredCourses.length})
                        {activeSemesterFilter !== "All"
                            ? ` · ${activeSemesterFilter}`
                            : ""}
                    </h2>

                    <div className="button-group">
                        <select
                            className="attendance-select"
                            aria-label="Select semester to view"
                            value={activeSemesterFilter}
                            onChange={e => setSelectedSemester(e.target.value)}
                        >
                            {sortedSemesters.map(sem => (
                                <option key={sem.id} value={sem.name}>
                                    {sem.name}
                                    {currentSemester?.id === sem.id
                                        ? " (Current)"
                                        : ""}
                                </option>
                            ))}
                            <option value="All">All semesters</option>
                        </select>

                        <label className="search-field">
                            <Search size={18} />
                            <input
                                placeholder="Search code, title, or lecturer"
                                aria-label="Search courses"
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
                                <th>Course</th>
                                <th>Semester</th>
                                <th>Assigned lecturer</th>
                                <th>Class slots</th>
                                <th>Enrolled students</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredCourses.map(course => {
                                const courseSemName =
                                    getEffectiveCourseSemesterName(
                                        course,
                                        sortedSemesters,
                                        clock?.dateKey
                                    );
                                const enrolledCount = enrollments.filter(item =>
                                    item.courses?.includes(course.code)
                                ).length;
                                const courseSlots = timetable.filter(
                                    slot => slot.code === course.code
                                );

                                const matchedLecturer = lecturers.find(
                                    lec =>
                                        (course.lecturerId &&
                                            lec.id === course.lecturerId) ||
                                        (!course.lecturerId &&
                                            lec.name === course.lecturer)
                                );

                                const hasLegacyUnmatchedLecturer =
                                    !matchedLecturer &&
                                    course.lecturer &&
                                    course.lecturer !== "Unassigned";

                                return (
                                    <tr key={course.code}>
                                        <td>
                                            <div className="course-identity">
                                                <i
                                                    className={`course-dot ${course.accent ?? "purple"
                                                        }`}
                                                />
                                                <div>
                                                    <small>{course.code}</small>
                                                    <strong>{course.name}</strong>
                                                </div>
                                            </div>
                                        </td>

                                        <td>
                                            <span className="course-pill">
                                                {courseSemName}
                                            </span>
                                        </td>

                                        <td>
                                            <select
                                                className="attendance-select"
                                                aria-label={`Assign lecturer for ${course.code}`}
                                                value={
                                                    matchedLecturer?.id ??
                                                    (hasLegacyUnmatchedLecturer
                                                        ? "__legacy__"
                                                        : "")
                                                }
                                                onChange={e => {
                                                    if (e.target.value === "__legacy__") {
                                                        return;
                                                    }
                                                    onAssignLecturerCourse(
                                                        course.code,
                                                        e.target.value || null
                                                    );
                                                    setFeedback({
                                                        success: true,
                                                        message: `Updated lecturer assignment for ${course.code}.`
                                                    });
                                                }}
                                            >
                                                <option value="">Unassigned</option>
                                                {hasLegacyUnmatchedLecturer && (
                                                    <option value="__legacy__">
                                                        {course.lecturer} (unlinked)
                                                    </option>
                                                )}
                                                {lecturers.map(lec => (
                                                    <option key={lec.id} value={lec.id}>
                                                        {lec.name} ({lec.idNumber})
                                                    </option>
                                                ))}
                                            </select>
                                        </td>

                                        <td>
                                            {onManageCourseSlots ? (
                                                <button
                                                    type="button"
                                                    className="text-button"
                                                    onClick={() =>
                                                        onManageCourseSlots(
                                                            course.code
                                                        )
                                                    }
                                                >
                                                    {courseSlots.length}{" "}
                                                    {courseSlots.length === 1
                                                        ? "slot"
                                                        : "slots"}
                                                    <ArrowRight size={15} />
                                                </button>
                                            ) : (
                                                <span>{courseSlots.length}</span>
                                            )}
                                        </td>

                                        <td>
                                            <strong>{enrolledCount}</strong>
                                            <span className="muted">
                                                {" "}
                                                {enrolledCount === 1
                                                    ? "student"
                                                    : "students"}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="button-group">
                                                <button
                                                    type="button"
                                                    className="secondary-button"
                                                    onClick={() => openEditForm(course)}
                                                >
                                                    <Pencil size={16} />
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    className="icon-button danger-icon-button"
                                                    aria-label={`Delete ${course.code}`}
                                                    title={`Delete ${course.code}`}
                                                    onClick={() =>
                                                        handleDelete(course.code)
                                                    }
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

                {!filteredCourses.length && (
                    <EmptyState message="No courses found. Create a course to get started." />
                )}
            </section>

            <section className="panel">
                <PanelHeading title="Lecturer course assignments" />
                <p className="muted">
                    View active lecturers and assign multiple courses to each lecturer.
                </p>

                {!lecturers.length ? (
                    <EmptyState message="No active lecturer accounts registered yet." />
                ) : (
                    <div className="managed-class-list">
                        {lecturers.map(lecturer => {
                            const assignedCodes = getAccountCourses(
                                lecturer,
                                enrollments,
                                courses
                            );
                            const isManaging = managingLecturerId === lecturer.id;

                            return (
                                <article className="managed-class" key={lecturer.id}>
                                    <div className="managed-class-top">
                                        <div>
                                            <span className="category-tag">
                                                {lecturer.idNumber}
                                            </span>
                                            <h3>{lecturer.name}</h3>
                                            <p className="muted">
                                                {lecturer.email} · {lecturer.department}
                                            </p>
                                        </div>

                                        {!isManaging && (
                                            <button
                                                type="button"
                                                className="secondary-button"
                                                onClick={() =>
                                                    startManagingLecturer(lecturer)
                                                }
                                            >
                                                <Pencil size={16} />
                                                Assign courses
                                            </button>
                                        )}
                                    </div>

                                    {isManaging ? (
                                        <div className="lecturer-course-picker">
                                            <strong>Select assigned courses:</strong>
                                            {sortedCourses.length ? (
                                                <div className="course-checkbox-grid">
                                                    {sortedCourses.map(course => {
                                                        const checked =
                                                            selectedLecturerCodes.includes(
                                                                course.code
                                                            );
                                                        return (
                                                            <label
                                                                key={course.code}
                                                                className={`course-checkbox-card ${checked
                                                                        ? "checked"
                                                                        : ""
                                                                    }`}
                                                            >
                                                                <input
                                                                    type="checkbox"
                                                                    checked={checked}
                                                                    onChange={() =>
                                                                        toggleLecturerCourseSelection(
                                                                            course.code
                                                                        )
                                                                    }
                                                                />
                                                                <div>
                                                                    <strong>
                                                                        {course.code}
                                                                    </strong>
                                                                    <span>
                                                                        {course.name}
                                                                    </span>
                                                                </div>
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <p className="muted">
                                                    Create a course above first.
                                                </p>
                                            )}

                                            <div className="button-group">
                                                <button
                                                    type="button"
                                                    className="primary-button"
                                                    onClick={() =>
                                                        saveLecturerAssignments(
                                                            lecturer
                                                        )
                                                    }
                                                >
                                                    <Save size={16} />
                                                    Save assignments
                                                </button>
                                                <button
                                                    type="button"
                                                    className="secondary-button"
                                                    onClick={() =>
                                                        setManagingLecturerId(null)
                                                    }
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="tag-list">
                                            {assignedCodes.length ? (
                                                assignedCodes.map(code => (
                                                    <span
                                                        key={code}
                                                        className="course-pill"
                                                    >
                                                        {code}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="muted">
                                                    No courses assigned yet.
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* Academic semesters section placed at the end of the page */}
            <div ref={semesterSectionRef} style={{ display: "contents" }}>
                {semesterFeedback && (
                    <p
                        className={`feedback ${semesterFeedback.success ? "" : "error"}`}
                        role="status"
                    >
                        {semesterFeedback.message}
                    </p>
                )}

                {showSemesterForm && (
                    <section className="panel class-config-panel">
                        <div className="panel-heading">
                            <h2>
                                {editingSemesterId
                                    ? "Edit academic semester"
                                    : "Add academic semester"}
                            </h2>
                            <button
                                type="button"
                                className="icon-button"
                                onClick={() => setShowSemesterForm(false)}
                                aria-label="Close semester form"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form
                            className="class-config-form"
                            onSubmit={handleSemesterSubmit}
                        >
                            <div className="form-grid">
                                <label className="field span-two">
                                    <span>Semester session name</span>
                                    <input
                                        placeholder="e.g. Sem 1 2026/2027"
                                        value={semesterForm.name}
                                        onChange={e =>
                                            setSemesterForm(prev => ({
                                                ...prev,
                                                name: e.target.value
                                            }))
                                        }
                                        required
                                    />
                                </label>

                                <label className="field">
                                    <span>Semester start date</span>
                                    <input
                                        type="date"
                                        value={semesterForm.startDate}
                                        onChange={e =>
                                            setSemesterForm(prev => ({
                                                ...prev,
                                                startDate: e.target.value
                                            }))
                                        }
                                        required
                                    />
                                </label>

                                <label className="field">
                                    <span>Semester end date</span>
                                    <input
                                        type="date"
                                        min={semesterForm.startDate || undefined}
                                        value={semesterForm.endDate}
                                        onChange={e =>
                                            setSemesterForm(prev => ({
                                                ...prev,
                                                endDate: e.target.value
                                            }))
                                        }
                                        required
                                    />
                                </label>
                            </div>

                            <div className="button-group">
                                <button type="submit" className="primary-button">
                                    <Save size={18} />
                                    {editingSemesterId
                                        ? "Save semester"
                                        : "Create semester"}
                                </button>
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() => setShowSemesterForm(false)}
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </section>
                )}

                <section className="panel">
                    <div className="toolbar">
                        <h2>Academic semesters</h2>
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={openCreateSemester}
                        >
                            <Plus size={18} />
                            Add semester
                        </button>
                    </div>

                    <div className="table-scroll">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Semester session</th>
                                    <th>Start date</th>
                                    <th>End date</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sortedSemesters.map(sem => {
                                    const isCurrent =
                                        clock?.dateKey &&
                                        sem.startDate <= clock.dateKey &&
                                        clock.dateKey <= sem.endDate;

                                    return (
                                        <tr key={sem.id}>
                                            <td>
                                                <strong>{sem.name}</strong>
                                            </td>
                                            <td>{formatDate(sem.startDate)}</td>
                                            <td>{formatDate(sem.endDate)}</td>
                                            <td>
                                                {isCurrent ? (
                                                    <span className="status present">
                                                        <CheckCircle2 size={14} />
                                                        Current semester
                                                    </span>
                                                ) : sem.endDate <
                                                    (clock?.dateKey ?? "") ? (
                                                    <span className="status not-marked">
                                                        Ended
                                                    </span>
                                                ) : (
                                                    <span className="status pending-review">
                                                        Upcoming
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                <div className="button-group">
                                                    <button
                                                        type="button"
                                                        className="secondary-button"
                                                        onClick={() =>
                                                            openEditSemester(sem)
                                                        }
                                                    >
                                                        <Pencil size={16} />
                                                        Edit dates
                                                    </button>
                                                    {onDeleteSemester &&
                                                        sortedSemesters.length >
                                                        1 && (
                                                            <button
                                                                type="button"
                                                                className="icon-button danger-icon-button"
                                                                aria-label={`Delete ${sem.name}`}
                                                                title={`Delete ${sem.name}`}
                                                                onClick={() => {
                                                                    const err =
                                                                        onDeleteSemester(
                                                                            sem.id
                                                                        );
                                                                    setSemesterFeedback(
                                                                        err
                                                                            ? {
                                                                                success: false,
                                                                                message: err
                                                                            }
                                                                            : {
                                                                                success: true,
                                                                                message: `Deleted semester "${sem.name}".`
                                                                            }
                                                                    );
                                                                }}
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </div>
    );
}

export { AdminCourse, AdminCourse as AdminCourses };
