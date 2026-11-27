import { useState } from "react";

import {
    Plus,
    Pencil,
    Save,
    X,
    Clock3,
    MapPin,
    ClipboardCheck
} from "lucide-react";

import {
    PageHeading,
    PanelHeading,
    EmptyState
} from "../components/PortalUI";

import {
    ATTENDANCE_METHODS,
    getCourse,
    formatDate,
    formatTime,
    formatTimeRange,
    isSessionEnded,
    hasSessionStarted,
    isAttendanceOpen,
    getSessionPhase
} from "../utils/portal";


function createForm(courses, clock, session = null) {
    return {
        code: session?.code ?? courses[0]?.code ?? "",
        date: session?.date ?? clock.dateKey,
        start: session?.start ?? "15:00",
        end: session?.end ?? "16:00",
        location: session?.location ?? "",

        attendance: {
            enabled: session?.attendance?.enabled ?? false,

            method:
                session?.attendance?.method ??
                "Facial recognition",

            opens:
                session?.attendance?.opens ??
                session?.start ??
                "15:00",

            closes:
                session?.attendance?.closes ??
                session?.end ??
                "15:15",

            latitude: session?.attendance?.latitude ?? "",
            longitude: session?.attendance?.longitude ?? "",
            radius: session?.attendance?.radius ?? 100
        }
    };
}


export default function ClassManagement({
                                            courses,
                                            sessions,
                                            clock,
                                            onSave,
                                            onOpenAttendance,
                                            initialId
                                        }) {
    const initialSession = sessions.find(
        item =>
            item.id === initialId &&
            !isSessionEnded(item, clock)
    );

    const [editingId, setEditingId] = useState(
        initialSession?.id ?? null
    );

    const [showForm, setShowForm] = useState(
        Boolean(initialSession)
    );

    const [form, setForm] = useState(
        () => createForm(courses, clock, initialSession)
    );

    const [feedback, setFeedback] = useState(null);
    const [courseFilter, setCourseFilter] = useState("All");

    const editingSession = sessions.find(
        item => item.id === editingId
    );

    const classStarted = Boolean(
        editingSession &&
        hasSessionStarted(editingSession, clock)
    );

    const upcoming = sessions
        .filter(item =>
            !isSessionEnded(item, clock) &&
            (
                courseFilter === "All" ||
                item.code === courseFilter
            )
        )
        .sort((a, b) =>
            `${a.date} ${a.start}`.localeCompare(
                `${b.date} ${b.start}`
            )
        );


    function updateField(key, value) {
        setForm(previous => ({
            ...previous,
            [key]: value
        }));
    }

    function updateAttendance(key, value) {
        setForm(previous => ({
            ...previous,

            attendance: {
                ...previous.attendance,
                [key]: value
            }
        }));
    }

    function createClass() {
        setEditingId(null);
        setForm(createForm(courses, clock));
        setFeedback(null);
        setShowForm(true);
    }

    function editClass(session) {
        setEditingId(session.id);
        setForm(createForm(courses, clock, session));
        setFeedback(null);
        setShowForm(true);

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    function handleSubmit(event) {
        event.preventDefault();

        const error = onSave(form, editingId);

        if (error) {
            setFeedback({
                success: false,
                message: error
            });

            return;
        }

        setFeedback({
            success: true,
            message: editingId
                ? "Class updated successfully."
                : "Class scheduled successfully."
        });

        setShowForm(false);
        setEditingId(null);
    }

    const requiresLocation =
        form.attendance.method ===
        "Facial recognition + location";


    return (
        <div className="page">
            <PageHeading
                title="Class management"
                subtitle="Schedule classes and configure student attendance."
            >
                <button
                    className="primary-button"
                    onClick={createClass}
                    disabled={!courses.length}
                >
                    <Plus size={19} />
                    Create class
                </button>
            </PageHeading>

            {feedback && (
                <p
                    className={`feedback ${
                        feedback.success ? "" : "error"
                    }`}
                    role="status"
                >
                    {feedback.message}
                </p>
            )}

            {showForm && (
                <section className="panel class-config-panel">
                    <div className="panel-heading">
                        <h2>
                            {editingId
                                ? "Edit class"
                                : "Schedule a new class"}
                        </h2>

                        <button
                            className="icon-button"
                            onClick={() => setShowForm(false)}
                            aria-label="Close class form"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    <form
                        className="class-config-form"
                        onSubmit={handleSubmit}
                    >
                        <h3>Class information</h3>

                        {classStarted && (
                            <p className="muted">
                                This class has started. Only
                                attendance settings can be changed.
                            </p>
                        )}

                        <div className="form-grid">
                            <label className="field">
                                <span>Course</span>

                                <select
                                    value={form.code}
                                    disabled={classStarted}
                                    onChange={event =>
                                        updateField(
                                            "code",
                                            event.target.value
                                        )
                                    }
                                    required
                                >
                                    {courses.map(course => (
                                        <option
                                            key={course.code}
                                            value={course.code}
                                        >
                                            {course.code} — {course.name}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="field">
                                <span>Class date</span>

                                <input
                                    type="date"
                                    value={form.date}
                                    min={clock.dateKey}
                                    disabled={classStarted}
                                    onChange={event =>
                                        updateField(
                                            "date",
                                            event.target.value
                                        )
                                    }
                                    required
                                />
                            </label>

                            <label className="field">
                                <span>Class starts</span>

                                <input
                                    type="time"
                                    value={form.start}
                                    disabled={classStarted}
                                    onChange={event =>
                                        updateField(
                                            "start",
                                            event.target.value
                                        )
                                    }
                                    required
                                />
                            </label>

                            <label className="field">
                                <span>Class ends</span>

                                <input
                                    type="time"
                                    value={form.end}
                                    disabled={classStarted}
                                    onChange={event =>
                                        updateField(
                                            "end",
                                            event.target.value
                                        )
                                    }
                                    required
                                />
                            </label>

                            <label className="field span-two">
                                <span>Class venue</span>

                                <input
                                    placeholder="e.g. Lab 1"
                                    value={form.location}
                                    disabled={classStarted}
                                    onChange={event =>
                                        updateField(
                                            "location",
                                            event.target.value
                                        )
                                    }
                                    required
                                />
                            </label>
                        </div>

                        <hr />

                        <h3>Attendance settings</h3>

                        <label className="enable-attendance">
                            <div>
                                <strong>
                                    Enable attendance check-in
                                </strong>

                                <p className="muted">
                                    Allow students to submit attendance
                                    during the configured window.
                                </p>
                            </div>

                            <input
                                type="checkbox"
                                className="toggle-switch"
                                checked={form.attendance.enabled}
                                onChange={event =>
                                    updateAttendance(
                                        "enabled",
                                        event.target.checked
                                    )
                                }
                            />
                        </label>

                        <label className="field">
                            <span>Verification method</span>

                            <select
                                value={form.attendance.method}
                                onChange={event =>
                                    updateAttendance(
                                        "method",
                                        event.target.value
                                    )
                                }
                            >
                                {ATTENDANCE_METHODS.map(method => (
                                    <option key={method} value={method}>
                                        {method}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <div className="form-grid">
                            <label className="field">
                                <span>Attendance opens</span>

                                <input
                                    type="time"
                                    value={form.attendance.opens}
                                    min={form.start}
                                    max={form.end}
                                    onChange={event =>
                                        updateAttendance(
                                            "opens",
                                            event.target.value
                                        )
                                    }
                                    required
                                />
                            </label>

                            <label className="field">
                                <span>Attendance closes</span>

                                <input
                                    type="time"
                                    value={form.attendance.closes}
                                    min={form.start}
                                    max={form.end}
                                    onChange={event =>
                                        updateAttendance(
                                            "closes",
                                            event.target.value
                                        )
                                    }
                                    required
                                />
                            </label>
                        </div>

                        {requiresLocation && (
                            <div className="location-settings">
                                <h3>Location verification</h3>

                                <p className="muted">
                                    Configure the permitted location
                                    for student attendance.
                                </p>

                                <div className="form-grid">
                                    <label className="field">
                                        <span>Latitude</span>

                                        <input
                                            type="number"
                                            step="any"
                                            min="-90"
                                            max="90"
                                            value={form.attendance.latitude}
                                            required
                                            onChange={event =>
                                                updateAttendance(
                                                    "latitude",
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </label>

                                    <label className="field">
                                        <span>Longitude</span>

                                        <input
                                            type="number"
                                            step="any"
                                            min="-180"
                                            max="180"
                                            value={form.attendance.longitude}
                                            required
                                            onChange={event =>
                                                updateAttendance(
                                                    "longitude",
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </label>

                                    <label className="field span-two">
                                        <span>
                                            Permitted radius (metres)
                                        </span>

                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            value={form.attendance.radius}
                                            required
                                            onChange={event =>
                                                updateAttendance(
                                                    "radius",
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </label>
                                </div>
                            </div>
                        )}

                        <div className="config-preview">
                            <Clock3 size={21} />

                            <div>
                                <strong>Student attendance window</strong>

                                <p>
                                    {form.attendance.opens &&
                                        formatTime(
                                            form.attendance.opens
                                        )}
                                    {" – "}
                                    {form.attendance.closes &&
                                        formatTime(
                                            form.attendance.closes
                                        )}
                                </p>
                            </div>
                        </div>

                        <div className="button-group">
                            <button
                                type="submit"
                                className="primary-button"
                            >
                                <Save size={18} />
                                Save class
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
                <div className="panel-heading">
                    <h2>Scheduled classes</h2>

                    <select
                        className="attendance-select"
                        aria-label="Filter courses"
                        value={courseFilter}
                        onChange={event =>
                            setCourseFilter(event.target.value)
                        }
                    >
                        <option value="All">All courses</option>

                        {courses.map(course => (
                            <option
                                key={course.code}
                                value={course.code}
                            >
                                {course.code}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="managed-class-list">
                    {upcoming.map(session => (
                        <article
                            className="managed-class"
                            key={session.id}
                        >
                            <div className="managed-class-top">
                                <div>
                                    <span className="category-tag">
                                        {session.code}
                                    </span>

                                    <h3>
                                        {getCourse(session.code)?.name}
                                    </h3>
                                </div>

                                <span className="muted">
                                    {getSessionPhase(session, clock)}
                                </span>
                            </div>

                            <div className="detail-meta">
                                <span>
                                    <Clock3 size={17} />
                                    {formatDate(session.date)}
                                    {" · "}
                                    {formatTimeRange(session)}
                                </span>

                                <span>
                                    <MapPin size={17} />
                                    {session.location}
                                </span>
                            </div>

                            <div className="managed-settings">
                                <div>
                                    <span>Attendance window</span>

                                    <strong>
                                        {session.attendance?.enabled
                                            ? `${formatTime(
                                                session.attendance.opens
                                            )} – ${formatTime(
                                                session.attendance.closes
                                            )}`
                                            : "Not enabled"}
                                    </strong>
                                </div>

                                <div>
                                    <span>Verification method</span>

                                    <strong>
                                        {session.attendance?.method ??
                                            "Not configured"}
                                    </strong>
                                </div>

                                <div>
                                    <span>Check-in status</span>

                                    <strong className={
                                        isAttendanceOpen(session, clock)
                                            ? "green-text"
                                            : "muted"
                                    }>
                                        {isAttendanceOpen(session, clock)
                                            ? "Open"
                                            : "Closed"}
                                    </strong>
                                </div>
                            </div>

                            <div className="button-group">
                                <button
                                    className="secondary-button"
                                    onClick={() => editClass(session)}
                                >
                                    <Pencil size={17} />
                                    Edit class
                                </button>

                                {hasSessionStarted(session, clock) && (
                                    <button
                                        className="primary-button"
                                        onClick={() =>
                                            onOpenAttendance(session.id)
                                        }
                                    >
                                        <ClipboardCheck size={17} />
                                        Manage attendance
                                    </button>
                                )}
                            </div>
                        </article>
                    ))}
                </div>

                {!upcoming.length && (
                    <EmptyState message="No upcoming classes." />
                )}
            </section>
        </div>
    );
}