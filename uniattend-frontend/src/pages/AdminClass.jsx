import { useState } from "react";
import {
    Plus,
    Pencil,
    Trash2,
    Save,
    X,
    CheckCircle2,
    XCircle,
    Clock3,
    CalendarClock,
    MapPin
} from "lucide-react";

import {
    PageHeading,
    Filters,
    EmptyState
} from "../components/PortalUI";

import {
    ALL_DAYS,
    FREQUENCY_LABELS,
    SLOT_FREQUENCIES,
    formatDate,
    formatTime,
    formatTimeRange,
    getCourseSemester,
    getCurrentSemester,
    getEffectiveCourseSemesterName,
    getFirstWeekdayOnOrAfter,
    getSlotDatesInSemester,
    getWeekday
} from "../utils/portal";

function emptySlotForm(
    courses,
    semesters,
    clockDateKey,
    defaultCourse = ""
) {
    const validDefault =
        defaultCourse && courses.some(c => c.code === defaultCourse)
            ? defaultCourse
            : (courses[0]?.code ?? "");
    const selectedCourse = courses.find(c => c.code === validDefault);
    const sem = getCourseSemester(selectedCourse, semesters, clockDateKey);
    const startDate = sem
        ? getFirstWeekdayOnOrAfter(sem.startDate, "Monday")
        : (clockDateKey ?? "2026-09-01");

    return {
        code: validDefault,
        frequency: "weekly",
        startDate,
        day: getWeekday(startDate),
        start: "10:00",
        end: "12:00",
        location: ""
    };
}

function describeSlotSchedule(slot, semester) {
    const frequency = slot.frequency ?? "weekly";
    const dates = semester ? getSlotDatesInSemester(slot, semester) : [];
    const first = dates[0] ?? slot.startDate;
    const last = dates[dates.length - 1];

    if (frequency === "once") {
        return first ? `Once on ${formatDate(first)}` : "Single session";
    }

    if (frequency === "monthly") {
        return first && last
            ? `Monthly · ${formatDate(first)} – ${formatDate(last)} (${dates.length})`
            : "Monthly";
    }

    const dayLabel = slot.day || (first ? getWeekday(first) : "");
    return first && last
        ? `Every ${dayLabel} · ${formatDate(first)} – ${formatDate(last)} (${dates.length})`
        : `Every ${dayLabel}`;
}

export default function AdminClass({
    courses,
    semesters = [],
    clock,
    timetable = [],
    requests = [],
    initialCourse = null,
    onSaveSlot,
    onDeleteSlot,
    onReviewRequest
}) {
    const sortedSemesters = [...semesters].sort((a, b) =>
        String(a.startDate).localeCompare(String(b.startDate))
    );
    const currentSemester = getCurrentSemester(
        sortedSemesters,
        clock?.dateKey
    );

    const initialCourseObj = initialCourse
        ? courses.find(c => c.code === initialCourse)
        : null;

    const [selectedSemester, setSelectedSemester] = useState(() =>
        initialCourseObj
            ? getEffectiveCourseSemesterName(
                initialCourseObj,
                sortedSemesters,
                clock?.dateKey
            )
            : null
    );
    const activeSemesterFilter =
        selectedSemester ?? currentSemester?.name ?? "All";

    const [courseFilter, setCourseFilter] = useState(
        initialCourseObj ? initialCourseObj.code : "All"
    );
    const [frequencyFilter, setFrequencyFilter] = useState("All");
    const [dayFilter, setDayFilter] = useState("All");
    const [showSlotForm, setShowSlotForm] = useState(false);
    const [editingSlotId, setEditingSlotId] = useState(null);
    const [slotForm, setSlotForm] = useState(() =>
        emptySlotForm(
            courses,
            sortedSemesters,
            clock?.dateKey,
            initialCourse ?? ""
        )
    );

    const hasPending = requests.some(req => req.status === "Pending");
    const [requestFilter, setRequestFilter] = useState(
        hasPending ? "Pending" : "All"
    );
    const [notesById, setNotesById] = useState({});
    const [feedback, setFeedback] = useState(null);

    const sortedCourses = [...courses].sort((a, b) =>
        a.code.localeCompare(b.code)
    );

    const semesterCourses =
        activeSemesterFilter === "All"
            ? sortedCourses
            : sortedCourses.filter(
                c =>
                    getEffectiveCourseSemesterName(
                        c,
                        sortedSemesters,
                        clock?.dateKey
                    ) === activeSemesterFilter
            );

    const sortedSlots = [...timetable]
        .filter(slot => {
            const course = courses.find(c => c.code === slot.code);
            const courseSemName = getEffectiveCourseSemesterName(
                course,
                sortedSemesters,
                clock?.dateKey
            );
            const matchesSemester =
                activeSemesterFilter === "All" ||
                courseSemName === activeSemesterFilter;
            const matchesCourse =
                courseFilter === "All" || slot.code === courseFilter;
            const slotFreq = slot.frequency ?? "weekly";
            const matchesFreq =
                frequencyFilter === "All" || slotFreq === frequencyFilter;
            const slotDay =
                slot.day || (slot.startDate ? getWeekday(slot.startDate) : "");
            const matchesDay =
                dayFilter === "All" || slotDay === dayFilter;
            return (
                matchesSemester &&
                matchesCourse &&
                matchesFreq &&
                matchesDay
            );
        })
        .sort((a, b) => {
            const aDay = a.day || (a.startDate ? getWeekday(a.startDate) : "");
            const bDay = b.day || (b.startDate ? getWeekday(b.startDate) : "");
            const dayDiff =
                ALL_DAYS.indexOf(aDay) - ALL_DAYS.indexOf(bDay);
            if (dayDiff !== 0) return dayDiff;
            return a.start.localeCompare(b.start);
        });

    const sortedRequests = [...requests]
        .filter(req =>
            requestFilter === "All" ? true : req.status === requestFilter
        )
        .sort((a, b) =>
            String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))
        );

    const formCourse =
        sortedCourses.find(c => c.code === slotForm.code) ??
        semesterCourses[0] ??
        sortedCourses[0];
    const formCourseSemester = getCourseSemester(
        formCourse,
        sortedSemesters,
        clock?.dateKey
    );

    const previewDates = formCourseSemester
        ? getSlotDatesInSemester(
            { ...slotForm, code: formCourse?.code ?? slotForm.code },
            formCourseSemester
        )
        : [];

    function openCreateSlot() {
        const defaultCode =
            courseFilter !== "All"
                ? courseFilter
                : (semesterCourses[0]?.code ?? sortedCourses[0]?.code ?? "");
        setEditingSlotId(null);
        setSlotForm(
            emptySlotForm(
                sortedCourses,
                sortedSemesters,
                clock?.dateKey,
                defaultCode
            )
        );
        setFeedback(null);
        setShowSlotForm(true);
    }

    function openEditSlot(slot) {
        const course = courses.find(c => c.code === slot.code);
        const sem = getCourseSemester(
            course,
            sortedSemesters,
            clock?.dateKey
        );
        const resolvedStartDate =
            slot.startDate ||
            (sem && slot.day
                ? getFirstWeekdayOnOrAfter(sem.startDate, slot.day)
                : sem?.startDate ?? clock?.dateKey ?? "2026-09-01");

        setEditingSlotId(slot.id);
        setSlotForm({
            code: slot.code,
            frequency: slot.frequency ?? "weekly",
            startDate: resolvedStartDate,
            day: slot.day || getWeekday(resolvedStartDate),
            start: slot.start,
            end: slot.end,
            location: slot.location
        });
        setFeedback(null);
        setShowSlotForm(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function handleSlotCourseChange(nextCode) {
        const nextCourse = sortedCourses.find(c => c.code === nextCode);
        const nextSem = getCourseSemester(
            nextCourse,
            sortedSemesters,
            clock?.dateKey
        );

        setSlotForm(prev => {
            let nextStartDate = prev.startDate;
            if (
                nextSem &&
                (!nextStartDate ||
                    nextStartDate < nextSem.startDate ||
                    nextStartDate > nextSem.endDate)
            ) {
                nextStartDate =
                    prev.frequency === "weekly" && prev.day
                        ? getFirstWeekdayOnOrAfter(nextSem.startDate, prev.day)
                        : nextSem.startDate;
            }
            return {
                ...prev,
                code: nextCode,
                startDate: nextStartDate,
                day: nextStartDate ? getWeekday(nextStartDate) : prev.day
            };
        });
    }

    function handleSlotDayChange(nextDay) {
        setSlotForm(prev => {
            const nextStartDate = formCourseSemester
                ? getFirstWeekdayOnOrAfter(formCourseSemester.startDate, nextDay)
                : prev.startDate;
            return {
                ...prev,
                day: nextDay,
                startDate: nextStartDate
            };
        });
    }

    function handleSlotDateChange(nextDate) {
        setSlotForm(prev => ({
            ...prev,
            startDate: nextDate,
            day: nextDate ? getWeekday(nextDate) : prev.day
        }));
    }

    function handleSlotSubmit(event) {
        event.preventDefault();
        const selectedCode = formCourse?.code ?? "";

        const error = onSaveSlot(
            {
                ...slotForm,
                code: selectedCode,
                day: slotForm.startDate
                    ? getWeekday(slotForm.startDate)
                    : slotForm.day
            },
            editingSlotId
        );

        if (error) {
            setFeedback({ success: false, message: error });
            return;
        }

        setFeedback({
            success: true,
            message: editingSlotId
                ? "Class slot updated and semester schedule synced."
                : "Class slot added across the academic semester."
        });
        setShowSlotForm(false);
        setEditingSlotId(null);
    }

    function handleDecision(req, decision) {
        const note = (notesById[req.id] ?? "").trim();
        const error = onReviewRequest(req.id, decision, note);
        if (error) {
            setFeedback({ success: false, message: error });
            return;
        }

        setFeedback({
            success: true,
            message:
                decision === "Accepted"
                    ? `Accepted change request for ${req.course} and updated the schedule.`
                    : `Declined change request for ${req.course}.`
        });
    }

    return (
        <div className="page">
            <PageHeading
                title="Class slots & change requests"
                subtitle="Configure once, weekly, or monthly class slots bounded by each course's academic semester."
            >
                <button
                    type="button"
                    className="primary-button"
                    disabled={!sortedCourses.length}
                    onClick={openCreateSlot}
                >
                    <Plus size={19} />
                    Add class slot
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

            {showSlotForm && (
                <section className="panel class-config-panel">
                    <div className="panel-heading">
                        <h2>
                            {editingSlotId
                                ? "Edit course class slot"
                                : "Add course class slot"}
                        </h2>
                        <button
                            type="button"
                            className="icon-button"
                            onClick={() => setShowSlotForm(false)}
                            aria-label="Close slot form"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    <form className="class-config-form" onSubmit={handleSlotSubmit}>
                        <div className="form-grid">
                            <label className="field">
                                <span>Course</span>
                                <select
                                    value={formCourse?.code ?? ""}
                                    onChange={e =>
                                        handleSlotCourseChange(e.target.value)
                                    }
                                    required
                                >
                                    {sortedCourses.map(course => (
                                        <option
                                            key={course.code}
                                            value={course.code}
                                        >
                                            {course.code} — {course.name} (
                                            {getEffectiveCourseSemesterName(
                                                course,
                                                sortedSemesters,
                                                clock?.dateKey
                                            )}
                                            )
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="field">
                                <span>Schedule frequency</span>
                                <select
                                    value={slotForm.frequency}
                                    onChange={e =>
                                        setSlotForm(prev => ({
                                            ...prev,
                                            frequency: e.target.value
                                        }))
                                    }
                                    required
                                >
                                    {SLOT_FREQUENCIES.map(freq => (
                                        <option key={freq} value={freq}>
                                            {FREQUENCY_LABELS[freq]}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            {slotForm.frequency === "weekly" && (
                                <label className="field">
                                    <span>Day of week</span>
                                    <select
                                        value={slotForm.day}
                                        onChange={e =>
                                            handleSlotDayChange(e.target.value)
                                        }
                                        required
                                    >
                                        {ALL_DAYS.map(day => (
                                            <option key={day} value={day}>
                                                {day}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}

                            <label
                                className={`field ${slotForm.frequency !== "weekly"
                                        ? "span-two"
                                        : ""
                                    }`}
                            >
                                <span>
                                    {slotForm.frequency === "once"
                                        ? "Class date"
                                        : "First class date"}
                                </span>
                                <input
                                    type="date"
                                    min={formCourseSemester?.startDate}
                                    max={formCourseSemester?.endDate}
                                    value={slotForm.startDate}
                                    onChange={e =>
                                        handleSlotDateChange(e.target.value)
                                    }
                                    required
                                />
                            </label>

                            <label className="field">
                                <span>Start time</span>
                                <input
                                    type="time"
                                    value={slotForm.start}
                                    onChange={e =>
                                        setSlotForm(prev => ({
                                            ...prev,
                                            start: e.target.value
                                        }))
                                    }
                                    required
                                />
                            </label>

                            <label className="field">
                                <span>End time</span>
                                <input
                                    type="time"
                                    value={slotForm.end}
                                    onChange={e =>
                                        setSlotForm(prev => ({
                                            ...prev,
                                            end: e.target.value
                                        }))
                                    }
                                    required
                                />
                            </label>

                            <label className="field span-two">
                                <span>Venue / room</span>
                                <input
                                    placeholder="e.g. DK G, Lab 1"
                                    value={slotForm.location}
                                    onChange={e =>
                                        setSlotForm(prev => ({
                                            ...prev,
                                            location: e.target.value
                                        }))
                                    }
                                    required
                                />
                            </label>
                        </div>

                        {formCourseSemester && (
                            <div className="config-preview">
                                <CalendarClock size={21} />
                                <div>
                                    <strong>
                                        {formCourseSemester.name} (
                                        {formatDate(
                                            formCourseSemester.startDate
                                        )}{" "}
                                        –{" "}
                                        {formatDate(formCourseSemester.endDate)}
                                        )
                                    </strong>
                                    <p>
                                        {previewDates.length
                                            ? previewDates.length === 1
                                                ? `1 class on ${formatDate(
                                                    previewDates[0]
                                                )}`
                                                : `${previewDates.length
                                                } classes (${formatDate(
                                                    previewDates[0]
                                                )} – ${formatDate(
                                                    previewDates[
                                                    previewDates.length - 1
                                                    ]
                                                )})`
                                            : "Select a first class date within the semester"}
                                    </p>
                                </div>
                            </div>
                        )}

                        <div className="button-group">
                            <button type="submit" className="primary-button">
                                <Save size={18} />
                                {editingSlotId ? "Save slot" : "Add slot"}
                            </button>
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={() => setShowSlotForm(false)}
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                </section>
            )}

            <section className="panel">
                <div className="toolbar">
                    <h2>Lecturer time & venue change requests</h2>
                    <Filters
                        items={["All", "Pending", "Accepted", "Declined"]}
                        value={requestFilter}
                        onChange={setRequestFilter}
                    />
                </div>

                {!sortedRequests.length ? (
                    <EmptyState message="No matching lecturer change requests." />
                ) : (
                    <div className="managed-class-list">
                        {sortedRequests.map(req => {
                            const course = courses.find(
                                c => c.code === req.course
                            );
                            const isPending = req.status === "Pending";

                            return (
                                <article className="managed-class" key={req.id}>
                                    <div className="managed-class-top">
                                        <div>
                                            <div className="button-group">
                                                <span className="category-tag">
                                                    {req.course}
                                                </span>
                                                <span className="course-pill">
                                                    {req.scope === "slot"
                                                        ? "Weekly slot"
                                                        : "Single class"}
                                                </span>
                                            </div>
                                            <h3>
                                                {course?.name ?? req.course}
                                            </h3>
                                            <p className="muted">
                                                Requested by{" "}
                                                <strong>
                                                    {req.lecturerName}
                                                </strong>
                                                {req.createdAt
                                                    ? ` · ${formatDate(
                                                        req.createdAt
                                                    )}`
                                                    : ""}
                                            </p>
                                        </div>

                                        <span
                                            className={`status ${req.status === "Accepted"
                                                    ? "present"
                                                    : req.status === "Declined"
                                                        ? "absent"
                                                        : "pending-review"
                                                }`}
                                        >
                                            {req.status === "Accepted" ? (
                                                <CheckCircle2 size={15} />
                                            ) : req.status === "Declined" ? (
                                                <XCircle size={15} />
                                            ) : (
                                                <Clock3 size={15} />
                                            )}
                                            {req.status}
                                        </span>
                                    </div>

                                    <div className="request-comparison">
                                        <div className="request-slot-box">
                                            <span>Current schedule</span>
                                            <strong>
                                                {req.scope === "slot"
                                                    ? req.currentDay
                                                    : formatDate(
                                                        req.currentDate
                                                    )}
                                                {" · "}
                                                {formatTime(req.currentStart)}{" "}
                                                – {formatTime(req.currentEnd)}
                                            </strong>
                                            <p className="muted">
                                                Venue: {req.currentLocation}
                                            </p>
                                        </div>

                                        <div className="request-slot-box proposed">
                                            <span>Proposed schedule</span>
                                            <strong>
                                                {req.scope === "slot"
                                                    ? req.proposedDay
                                                    : formatDate(
                                                        req.proposedDate
                                                    )}
                                                {" · "}
                                                {formatTime(req.proposedStart)}{" "}
                                                – {formatTime(req.proposedEnd)}
                                            </strong>
                                            <p className="muted">
                                                Venue: {req.proposedLocation}
                                            </p>
                                        </div>
                                    </div>

                                    <p className="muted">
                                        <strong>Lecturer reason:</strong>{" "}
                                        {req.reason}
                                    </p>

                                    {isPending ? (
                                        <div className="request-review-controls">
                                            <input
                                                className="review-note-input"
                                                placeholder="Optional review note for lecturer (e.g. Venue confirmed / Room unavailable)..."
                                                value={notesById[req.id] ?? ""}
                                                onChange={e =>
                                                    setNotesById(prev => ({
                                                        ...prev,
                                                        [req.id]:
                                                            e.target.value
                                                    }))
                                                }
                                            />
                                            <div className="button-group">
                                                <button
                                                    type="button"
                                                    className="primary-button"
                                                    onClick={() =>
                                                        handleDecision(
                                                            req,
                                                            "Accepted"
                                                        )
                                                    }
                                                >
                                                    <CheckCircle2 size={17} />
                                                    Accept
                                                </button>
                                                <button
                                                    type="button"
                                                    className="ua-btn ua-btn-danger"
                                                    onClick={() =>
                                                        handleDecision(
                                                            req,
                                                            "Declined"
                                                        )
                                                    }
                                                >
                                                    <XCircle size={17} />
                                                    Decline
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <p className="muted">
                                            Reviewed
                                            {req.reviewedBy
                                                ? ` by ${req.reviewedBy}`
                                                : ""}
                                            {req.adminNote
                                                ? ` — "${req.adminNote}"`
                                                : ""}
                                        </p>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            <section className="panel">
                <div className="toolbar">
                    <h2>Course class slots ({sortedSlots.length})</h2>

                    <div className="button-group">
                        <select
                            className="attendance-select"
                            aria-label="Filter slots by semester"
                            value={activeSemesterFilter}
                            onChange={e => {
                                setSelectedSemester(e.target.value);
                                setCourseFilter("All");
                            }}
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

                        <select
                            className="attendance-select"
                            aria-label="Filter slots by course"
                            value={courseFilter}
                            onChange={e => setCourseFilter(e.target.value)}
                        >
                            <option value="All">All courses</option>
                            {semesterCourses.map(course => (
                                <option key={course.code} value={course.code}>
                                    {course.code} — {course.name}
                                </option>
                            ))}
                        </select>

                        <select
                            className="attendance-select"
                            aria-label="Filter slots by frequency"
                            value={frequencyFilter}
                            onChange={e => setFrequencyFilter(e.target.value)}
                        >
                            <option value="All">All frequencies</option>
                            {SLOT_FREQUENCIES.map(freq => (
                                <option key={freq} value={freq}>
                                    {FREQUENCY_LABELS[freq]}
                                </option>
                            ))}
                        </select>

                        <select
                            className="attendance-select"
                            aria-label="Filter slots by day"
                            value={dayFilter}
                            onChange={e => setDayFilter(e.target.value)}
                        >
                            <option value="All">All days</option>
                            {ALL_DAYS.map(day => (
                                <option key={day} value={day}>
                                    {day}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="table-scroll">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Course</th>
                                <th>Frequency</th>
                                <th>Schedule & semester window</th>
                                <th>Class time</th>
                                <th>Venue</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedSlots.map(slot => {
                                const course = courses.find(
                                    c => c.code === slot.code
                                );
                                const slotSem = getCourseSemester(
                                    course,
                                    sortedSemesters,
                                    clock?.dateKey
                                );
                                const freq = slot.frequency ?? "weekly";

                                return (
                                    <tr key={slot.id}>
                                        <td>
                                            <div className="course-identity">
                                                <i
                                                    className={`course-dot ${course?.accent ??
                                                        "purple"
                                                        }`}
                                                />
                                                <div>
                                                    <small>
                                                        {slot.code} ·{" "}
                                                        {slotSem?.name ?? ""}
                                                    </small>
                                                    <strong>
                                                        {course?.name ??
                                                            slot.code}
                                                    </strong>
                                                    <span>
                                                        {course?.lecturer ??
                                                            "Unassigned"}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className="course-pill">
                                                {FREQUENCY_LABELS[freq] ?? freq}
                                            </span>
                                        </td>
                                        <td>
                                            <strong>
                                                {describeSlotSchedule(
                                                    slot,
                                                    slotSem
                                                )}
                                            </strong>
                                        </td>
                                        <td>
                                            <span>
                                                {formatTimeRange(slot)}
                                            </span>
                                        </td>
                                        <td>
                                            <span className="detail-meta">
                                                <span>
                                                    <MapPin size={16} />
                                                    {slot.location}
                                                </span>
                                            </span>
                                        </td>
                                        <td>
                                            <div className="button-group">
                                                <button
                                                    type="button"
                                                    className="secondary-button"
                                                    onClick={() =>
                                                        openEditSlot(slot)
                                                    }
                                                >
                                                    <Pencil size={16} />
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    className="icon-button danger-icon-button"
                                                    aria-label={`Delete ${slot.code} slot`}
                                                    title="Delete class slot"
                                                    onClick={() => {
                                                        onDeleteSlot(slot.id);
                                                        if (
                                                            editingSlotId ===
                                                            slot.id
                                                        ) {
                                                            setShowSlotForm(
                                                                false
                                                            );
                                                            setEditingSlotId(
                                                                null
                                                            );
                                                        }
                                                        setFeedback({
                                                            success: true,
                                                            message: `Deleted ${slot.code} class slot.`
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

                {!sortedSlots.length && (
                    <EmptyState message="No class slots scheduled for the selected filters." />
                )}
            </section>
        </div>
    );
}

export { AdminClass, AdminClass as AdminClassSlots };
