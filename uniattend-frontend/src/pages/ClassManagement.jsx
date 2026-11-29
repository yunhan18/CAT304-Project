import { useState } from "react";

import {
    Pencil,
    Save,
    X,
    Clock3,
    MapPin,
    ClipboardCheck,
    Send,
    CalendarClock,
    CheckCircle2,
    XCircle,
    Trash2
} from "lucide-react";

import {
    PageHeading,
    PanelHeading,
    EmptyState
} from "../components/PortalUI";

import {
    ALL_DAYS,
    ATTENDANCE_METHODS,
    getCourse,
    getCourseSemester,
    getWeekday,
    getSlotIdFromSession,
    formatDate,
    formatTime,
    formatTimeRange,
    isSessionEnded,
    hasSessionStarted,
    isAttendanceOpen,
    getSessionPhase
} from "../utils/portal";


function createAttendanceForm(session) {
    return {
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
    };
}

function createRequestForm(session, matchedSlot) {
    return {
        scope: "session",
        proposedDate: session?.date ?? "",
        proposedDay:
            matchedSlot?.day ??
            (session?.date ? getWeekday(session.date) : "Monday"),
        proposedStart: session?.start ?? "08:00",
        proposedEnd: session?.end ?? "09:00",
        proposedLocation: session?.location ?? "",
        reason: ""
    };
}

function RequestStatusBadge({ status }) {
    if (status === "Accepted") {
        return (
            <span className="status present">
                <CheckCircle2 size={15} />
                Accepted
            </span>
        );
    }

    if (status === "Declined") {
        return (
            <span className="status absent">
                <XCircle size={15} />
                Declined
            </span>
        );
    }

    return (
        <span className="status pending-review">
            <Clock3 size={15} />
            Pending review
        </span>
    );
}


export default function ClassManagement({
                                            courses,
                                            semesters = [],
                                            sessions,
                                            timetable = [],
                                            requests = [],
                                            clock,
                                            onSaveAttendance,
                                            onSubmitChangeRequest,
                                            onCancelRequest,
                                            onOpenAttendance,
                                            initialId
                                        }) {
    const initialSession = sessions.find(
        item =>
            item.id === initialId &&
            !isSessionEnded(item, clock)
    );

    const [activeSessionId, setActiveSessionId] = useState(
        initialSession?.id ?? null
    );
    const [panelMode, setPanelMode] = useState("attendance"); // "attendance" | "request"

    const [attendanceForm, setAttendanceForm] = useState(
        () => createAttendanceForm(initialSession)
    );

    const initialSlotId = getSlotIdFromSession(initialSession);
    const initialSlot = timetable.find(
        slot => String(slot.id) === String(initialSlotId)
    );

    const [requestForm, setRequestForm] = useState(
        () => createRequestForm(initialSession, initialSlot)
    );

    const [feedback, setFeedback] = useState(null);
    const [courseFilter, setCourseFilter] = useState("All");

    const activeSession = sessions.find(
        item =>
            item.id === activeSessionId &&
            !isSessionEnded(item, clock)
    );

    const activeSlotId = getSlotIdFromSession(activeSession);
    const activeSlot = timetable.find(
        slot => String(slot.id) === String(activeSlotId)
    );
    const activeSlotIsWeekly =
        Boolean(activeSlot) && (activeSlot.frequency ?? "weekly") === "weekly";
    const activeCourseSemester = activeSession
        ? getCourseSemester(
            getCourse(activeSession.code),
            semesters,
            clock.dateKey
        )
        : null;

    const canRequestForActive = Boolean(
        activeSession && !hasSessionStarted(activeSession, clock)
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

    const sortedRequests = [...requests].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))
    );

    function openAttendanceConfig(session) {
        const slotId = getSlotIdFromSession(session);
        const slot = timetable.find(item => String(item.id) === String(slotId));

        setActiveSessionId(session.id);
        setPanelMode("attendance");
        setAttendanceForm(createAttendanceForm(session));
        setRequestForm(createRequestForm(session, slot));
        setFeedback(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function openChangeRequest(session) {
        const slotId = getSlotIdFromSession(session);
        const slot = timetable.find(item => String(item.id) === String(slotId));

        setActiveSessionId(session.id);
        setPanelMode("request");
        setAttendanceForm(createAttendanceForm(session));
        setRequestForm(createRequestForm(session, slot));
        setFeedback(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function updateAttendanceField(key, value) {
        setAttendanceForm(previous => ({
            ...previous,
            [key]: value
        }));
    }

    function handleAttendanceSubmit(event) {
        event.preventDefault();
        if (!activeSession) return;

        const error = onSaveAttendance(activeSession.id, attendanceForm);
        if (error) {
            setFeedback({ success: false, message: error });
            return;
        }

        setFeedback({
            success: true,
            message: "Attendance check-in settings saved."
        });
        setActiveSessionId(null);
    }

    function handleRequestSubmit(event) {
        event.preventDefault();
        if (!activeSession) return;

        const error = onSubmitChangeRequest(activeSession, {
            ...requestForm,
            slotId: activeSlot ? String(activeSlot.id) : null
        });

        if (error) {
            setFeedback({ success: false, message: error });
            return;
        }

        setFeedback({
            success: true,
            message:
                "Time / venue change request submitted to administrator for review."
        });
        setActiveSessionId(null);
    }

    const requiresLocation =
        attendanceForm.method === "Facial recognition + location";

    return (
        <div className="page">
            <PageHeading
                title="Class management"
                subtitle="Configure attendance check-in settings or request a class time/venue change from an administrator."
            />

            {feedback && (
                <p
                    className={`feedback ${feedback.success ? "" : "error"}`}
                    role="status"
                >
                    {feedback.message}
                </p>
            )}

            {activeSession && (
                <section className="panel class-config-panel">
                    <div className="panel-heading">
                        <div>
                            <span className="category-tag">
                                {activeSession.code}
                            </span>
                            <h2 style={{ marginTop: 8 }}>
                                {getCourse(activeSession.code)?.name}
                            </h2>
                            <p className="muted">
                                {formatDate(activeSession.date)} ·{" "}
                                {formatTimeRange(activeSession)} ·{" "}
                                {activeSession.location}
                            </p>
                        </div>

                        <button
                            type="button"
                            className="icon-button"
                            onClick={() => setActiveSessionId(null)}
                            aria-label="Close class panel"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    {canRequestForActive && (
                        <div className="ua-tab-group">
                            <button
                                type="button"
                                className={`ua-tab ${
                                    panelMode === "attendance" ? "active" : ""
                                }`}
                                onClick={() => setPanelMode("attendance")}
                            >
                                Attendance settings
                            </button>
                            <button
                                type="button"
                                className={`ua-tab ${
                                    panelMode === "request" ? "active" : ""
                                }`}
                                onClick={() => setPanelMode("request")}
                            >
                                Request time / venue change
                            </button>
                        </div>
                    )}

                    {panelMode === "request" && canRequestForActive ? (
                        <form
                            className="class-config-form"
                            onSubmit={handleRequestSubmit}
                        >
                            <p className="muted">
                                Class slots are managed by administrators. Submit
                                your proposed schedule or venue change below for
                                approval.
                            </p>

                            {activeCourseSemester && (
                                <p className="muted">
                                    Academic semester:{" "}
                                    <strong>{activeCourseSemester.name}</strong>{" "}
                                    ({formatDate(activeCourseSemester.startDate)}{" "}
                                    –{" "}
                                    {formatDate(activeCourseSemester.endDate)})
                                </p>
                            )}

                            {activeSlotIsWeekly && (
                                <label className="field">
                                    <span>Apply change to</span>
                                    <select
                                        value={requestForm.scope}
                                        onChange={e =>
                                            setRequestForm(prev => ({
                                                ...prev,
                                                scope: e.target.value
                                            }))
                                        }
                                    >
                                        <option value="session">
                                            This class session only (
                                            {formatDate(activeSession.date)})
                                        </option>
                                        <option value="slot">
                                            Recurring weekly slot (every{" "}
                                            {activeSlot.day})
                                        </option>
                                    </select>
                                </label>
                            )}

                            <div className="form-grid">
                                {requestForm.scope === "slot" &&
                                activeSlotIsWeekly ? (
                                    <label className="field">
                                        <span>Proposed day of week</span>
                                        <select
                                            value={requestForm.proposedDay}
                                            onChange={e =>
                                                setRequestForm(prev => ({
                                                    ...prev,
                                                    proposedDay: e.target.value
                                                }))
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
                                ) : (
                                    <label className="field">
                                        <span>Proposed date</span>
                                        <input
                                            type="date"
                                            min={clock.dateKey}
                                            max={activeCourseSemester?.endDate}
                                            value={requestForm.proposedDate}
                                            onChange={e =>
                                                setRequestForm(prev => ({
                                                    ...prev,
                                                    proposedDate: e.target.value
                                                }))
                                            }
                                            required
                                        />
                                    </label>
                                )}

                                <label className="field">
                                    <span>Proposed venue</span>
                                    <input
                                        placeholder="e.g. DK B or Lab 2"
                                        value={requestForm.proposedLocation}
                                        onChange={e =>
                                            setRequestForm(prev => ({
                                                ...prev,
                                                proposedLocation: e.target.value
                                            }))
                                        }
                                        required
                                    />
                                </label>

                                <label className="field">
                                    <span>Proposed start time</span>
                                    <input
                                        type="time"
                                        value={requestForm.proposedStart}
                                        onChange={e =>
                                            setRequestForm(prev => ({
                                                ...prev,
                                                proposedStart: e.target.value
                                            }))
                                        }
                                        required
                                    />
                                </label>

                                <label className="field">
                                    <span>Proposed end time</span>
                                    <input
                                        type="time"
                                        value={requestForm.proposedEnd}
                                        onChange={e =>
                                            setRequestForm(prev => ({
                                                ...prev,
                                                proposedEnd: e.target.value
                                            }))
                                        }
                                        required
                                    />
                                </label>

                                <label className="field span-two">
                                    <span>Reason for request</span>
                                    <textarea
                                        rows={3}
                                        placeholder="Explain why the time or venue needs to be changed..."
                                        value={requestForm.reason}
                                        onChange={e =>
                                            setRequestForm(prev => ({
                                                ...prev,
                                                reason: e.target.value
                                            }))
                                        }
                                        required
                                    />
                                </label>
                            </div>

                            <div className="button-group">
                                <button type="submit" className="primary-button">
                                    <Send size={18} />
                                    Submit change request
                                </button>
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() => setActiveSessionId(null)}
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    ) : (
                        <form
                            className="class-config-form"
                            onSubmit={handleAttendanceSubmit}
                        >
                            <h3>Attendance settings</h3>

                            <label className="enable-attendance">
                                <div>
                                    <strong>Enable attendance check-in</strong>
                                    <p className="muted">
                                        Allow students to submit attendance
                                        during the configured window.
                                    </p>
                                </div>

                                <input
                                    type="checkbox"
                                    className="toggle-switch"
                                    checked={attendanceForm.enabled}
                                    onChange={e =>
                                        updateAttendanceField(
                                            "enabled",
                                            e.target.checked
                                        )
                                    }
                                />
                            </label>

                            <label className="field">
                                <span>Verification method</span>
                                <select
                                    value={attendanceForm.method}
                                    onChange={e =>
                                        updateAttendanceField(
                                            "method",
                                            e.target.value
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
                                        value={attendanceForm.opens}
                                        min={activeSession.start}
                                        max={activeSession.end}
                                        onChange={e =>
                                            updateAttendanceField(
                                                "opens",
                                                e.target.value
                                            )
                                        }
                                        required
                                    />
                                </label>

                                <label className="field">
                                    <span>Attendance closes</span>
                                    <input
                                        type="time"
                                        value={attendanceForm.closes}
                                        min={activeSession.start}
                                        max={activeSession.end}
                                        onChange={e =>
                                            updateAttendanceField(
                                                "closes",
                                                e.target.value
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
                                        Configure the permitted location for
                                        student attendance.
                                    </p>

                                    <div className="form-grid">
                                        <label className="field">
                                            <span>Latitude</span>
                                            <input
                                                type="number"
                                                step="any"
                                                min="-90"
                                                max="90"
                                                value={attendanceForm.latitude}
                                                required
                                                onChange={e =>
                                                    updateAttendanceField(
                                                        "latitude",
                                                        e.target.value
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
                                                value={attendanceForm.longitude}
                                                required
                                                onChange={e =>
                                                    updateAttendanceField(
                                                        "longitude",
                                                        e.target.value
                                                    )
                                                }
                                            />
                                        </label>

                                        <label className="field span-two">
                                            <span>Permitted radius (metres)</span>
                                            <input
                                                type="number"
                                                min="1"
                                                step="1"
                                                value={attendanceForm.radius}
                                                required
                                                onChange={e =>
                                                    updateAttendanceField(
                                                        "radius",
                                                        e.target.value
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
                                        {attendanceForm.opens &&
                                            formatTime(attendanceForm.opens)}
                                        {" – "}
                                        {attendanceForm.closes &&
                                            formatTime(attendanceForm.closes)}
                                    </p>
                                </div>
                            </div>

                            <div className="button-group">
                                <button type="submit" className="primary-button">
                                    <Save size={18} />
                                    Save attendance settings
                                </button>
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() => setActiveSessionId(null)}
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    )}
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
                    {upcoming.map(session => {
                        const slotId = getSlotIdFromSession(session);
                        const hasPendingRequest = requests.some(
                            req =>
                                req.status === "Pending" &&
                                (req.sessionId === session.id ||
                                    (req.scope === "slot" &&
                                        slotId &&
                                        String(req.slotId) === String(slotId)))
                        );
                        const started = hasSessionStarted(session, clock);

                        return (
                            <article
                                className="managed-class"
                                key={session.id}
                            >
                                <div className="managed-class-top">
                                    <div>
                                        <div className="button-group">
                                            <span className="category-tag">
                                                {session.code}
                                            </span>
                                            {hasPendingRequest && (
                                                <span className="status pending-review">
                                                    <Clock3 size={14} />
                                                    Change requested
                                                </span>
                                            )}
                                        </div>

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
                                        <strong
                                            className={
                                                isAttendanceOpen(session, clock)
                                                    ? "green-text"
                                                    : "muted"
                                            }
                                        >
                                            {isAttendanceOpen(session, clock)
                                                ? "Open"
                                                : "Closed"}
                                        </strong>
                                    </div>
                                </div>

                                <div className="button-group">
                                    <button
                                        type="button"
                                        className="secondary-button"
                                        onClick={() =>
                                            openAttendanceConfig(session)
                                        }
                                    >
                                        <Pencil size={17} />
                                        Configure attendance
                                    </button>

                                    {!started && (
                                        <button
                                            type="button"
                                            className="secondary-button"
                                            onClick={() =>
                                                openChangeRequest(session)
                                            }
                                        >
                                            <CalendarClock size={17} />
                                            Request time / venue change
                                        </button>
                                    )}

                                    {started && (
                                        <button
                                            type="button"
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
                        );
                    })}
                </div>

                {!upcoming.length && (
                    <EmptyState message="No upcoming classes." />
                )}
            </section>

            <section className="panel">
                <PanelHeading title="My time & venue change requests" />

                {!sortedRequests.length ? (
                    <EmptyState message="You have not submitted any time or venue change requests." />
                ) : (
                    <div className="managed-class-list">
                        {sortedRequests.map(req => (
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
                                            {getCourse(req.course)?.name ??
                                                req.course}
                                        </h3>
                                    </div>

                                    <RequestStatusBadge status={req.status} />
                                </div>

                                <div className="request-comparison">
                                    <div className="request-slot-box">
                                        <span>Current schedule</span>
                                        <strong>
                                            {req.scope === "slot"
                                                ? req.currentDay
                                                : formatDate(req.currentDate)}
                                            {" · "}
                                            {formatTime(req.currentStart)} –{" "}
                                            {formatTime(req.currentEnd)}
                                        </strong>
                                        <p className="muted">
                                            Venue: {req.currentLocation}
                                        </p>
                                    </div>

                                    <div className="request-slot-box proposed">
                                        <span>Requested change</span>
                                        <strong>
                                            {req.scope === "slot"
                                                ? req.proposedDay
                                                : formatDate(req.proposedDate)}
                                            {" · "}
                                            {formatTime(req.proposedStart)} –{" "}
                                            {formatTime(req.proposedEnd)}
                                        </strong>
                                        <p className="muted">
                                            Venue: {req.proposedLocation}
                                        </p>
                                    </div>
                                </div>

                                <p className="muted">
                                    <strong>Reason:</strong> {req.reason}
                                </p>

                                {req.adminNote && (
                                    <p className="muted">
                                        <strong>Admin note:</strong>{" "}
                                        {req.adminNote}
                                    </p>
                                )}

                                {req.status === "Pending" && onCancelRequest && (
                                    <div className="button-group">
                                        <button
                                            type="button"
                                            className="secondary-button"
                                            onClick={() => {
                                                onCancelRequest(req.id);
                                                setFeedback({
                                                    success: true,
                                                    message:
                                                        "Pending request cancelled."
                                                });
                                            }}
                                        >
                                            <Trash2 size={16} />
                                            Cancel request
                                        </button>
                                    </div>
                                )}
                            </article>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
