import { useState } from "react";

import {
    Search,
    Download,
    Printer,
    ArrowRight
} from "lucide-react";

import {
    ATTENDANCE_STATUSES,
    lecturerProfile
} from "../data/portalData";

import {
    getCourse,
    getTodayClasses,
    getAttendanceStats,
    isSessionActive,
    sortSessions,
    formatDate,
    formatTimeRange,
    formatRate,
    downloadCSV
} from "../utils/portal";

import {
    PageHeading,
    PanelHeading,
    Metric,
    Status,
    LiveBadge,
    EmptyState,
    Filters
} from "../components/PortalUI";


// ========================================
// LECTURER DASHBOARD
// ========================================

export function LecturerDashboard({
                                      lecturer = lecturerProfile,
                                      courses,
                                      schedule,
                                      sessions,
                                      clock,
                                      navigate
                                  }) {
    const completed = sortSessions(
        sessions.filter(item => !isSessionActive(item, clock))
    );

    const latestSession = completed[0];

    const allStats = getAttendanceStats(
        sessions.flatMap(item => item.records)
    );

    const todayClasses = getTodayClasses(schedule, clock);

    const latestStats = latestSession
        ? getAttendanceStats(latestSession.records)
        : null;

    return (
        <div className="page">
            <PageHeading
                title={`Welcome, ${lecturer.name}.`}
                subtitle={clock.dateLabel}
            />

            <div className="three-column">
                <Metric
                    label="Assigned courses"
                    value={courses.length}
                />

                <Metric
                    label="Completed sessions"
                    value={completed.length}
                />

                <Metric
                    label="Pending reviews"
                    value={allStats.pending}
                    tone="orange-text"
                />
            </div>

            <div className="two-column">
                <section className="panel">
                    <PanelHeading
                        title="Latest completed session"
                        action="View records"
                        onClick={() =>
                            navigate("Attendance", latestSession?.id)
                        }
                    />

                    {latestSession ? (
                        <>
                            <h3>
                                {getCourse(latestSession.code)?.name}
                            </h3>

                            <p className="muted">
                                {latestSession.code}
                                {" · "}
                                {formatDate(latestSession.date)}
                            </p>

                            <div className="large-number">
                                {formatRate(latestStats.rate)}
                            </div>

                            <div className="distribution-bar">
                                {[
                                    ["present", latestStats.present],
                                    ["absent", latestStats.absent],
                                    ["pending", latestStats.pending],
                                    ["unmarked", latestStats.unmarked]
                                ].map(([type, count]) => (
                                    <span
                                        key={type}
                                        className={type}
                                        style={{
                                            width: `${
                                                latestStats.total
                                                    ? count / latestStats.total * 100
                                                    : 0
                                            }%`
                                        }}
                                    />
                                ))}
                            </div>

                            <div className="summary-strip">
                                <div>
                                    <strong>{latestStats.present}</strong>
                                    <span>Present</span>
                                </div>

                                <div>
                                    <strong>{latestStats.absent}</strong>
                                    <span>Absent</span>
                                </div>

                                <div>
                                    <strong>{latestStats.pending}</strong>
                                    <span>Pending</span>
                                </div>

                                <div>
                                    <strong>{latestStats.unmarked}</strong>
                                    <span>Unmarked</span>
                                </div>
                            </div>
                        </>
                    ) : (
                        <EmptyState message="No completed sessions yet." />
                    )}
                </section>

                <section className="panel">
                    <PanelHeading
                        title="Today's teaching"
                        action="Timetable"
                        onClick={() => navigate("Timetable")}
                    />

                    {todayClasses.map(item => {
                        const session = sessions.find(record =>
                            record.code === item.code &&
                            record.date === clock.dateKey &&
                            record.start === item.start
                        );

                        const active = isSessionActive(session, clock);

                        return (
                            <div
                                className="schedule-list-row"
                                key={item.id}
                            >
                                <i className={`course-dot ${getCourse(item.code)?.accent}`} />

                                <div className="grow">
                                    <strong>
                                        {getCourse(item.code)?.name}
                                    </strong>

                                    <p className="muted">
                                        {formatTimeRange(item)}
                                        {" · "}
                                        {item.location}
                                    </p>

                                    {active && <LiveBadge />}
                                </div>

                                {session ? (
                                    <button
                                        className="icon-button"
                                        onClick={() =>
                                            navigate("Attendance", session.id)
                                        }
                                        aria-label="Manage attendance"
                                    >
                                        <ArrowRight size={18} />
                                    </button>
                                ) : (
                                    <button
                                        className="secondary-button"
                                        onClick={() =>
                                            navigate("Class Management", item.id)
                                        }
                                    >
                                        Configure
                                    </button>
                                )}
                            </div>
                        );
                    })}

                    {!todayClasses.length && (
                        <p className="muted">
                            Your teaching schedule is clear today.
                        </p>
                    )}
                </section>
            </div>

            <section className="panel announcement-shortcut">
                <div>
                    <h2>Keep your students informed</h2>

                    <p className="muted">
                        Publish announcements, reminders and class updates.
                    </p>
                </div>

                <button
                    className="primary-button"
                    onClick={() => navigate("Announcements")}
                >
                    Create announcement
                    <ArrowRight size={18} />
                </button>
            </section>
        </div>
    );
}


// ========================================
// SHARED LECTURER COMPONENTS
// ========================================

function SessionPicker({
                           sessions,
                           selectedId,
                           onChange,
                           clock
                       }) {
    return (
        <label className="field">
            <span>Class session</span>

            <select
                value={selectedId}
                onChange={event => onChange(event.target.value)}
            >
                {sessions.map(session => (
                    <option key={session.id} value={session.id}>
                        {session.code}
                        {" — "}
                        {formatDate(session.date)}
                        {" — "}
                        {formatTimeRange(session)}
                        {isSessionActive(session, clock)
                            ? " (In progress)"
                            : ""}
                    </option>
                ))}
            </select>
        </label>
    );
}

function StudentRecordsTable({ records, onChange }) {
    return (
        <div className="table-scroll">
            <table className="data-table">
                <thead>
                <tr>
                    <th>Matric number</th>
                    <th>Student name</th>
                    <th>Attendance status</th>
                </tr>
                </thead>

                <tbody>
                {records.map(student => (
                    <tr key={student.matric}>
                        <td>{student.matric}</td>

                        <td>
                            <strong>{student.name}</strong>
                        </td>

                        <td>
                            {onChange ? (
                                <select
                                    className={`attendance-select ${
                                        student.status
                                            .toLowerCase()
                                            .replaceAll(" ", "-")
                                    }`}

                                    value={student.status}

                                    aria-label={`Attendance for ${student.name}`}

                                    onChange={event =>
                                        onChange(
                                            student.matric,
                                            event.target.value
                                        )
                                    }
                                >
                                    {ATTENDANCE_STATUSES.map(status => (
                                        <option
                                            value={status}
                                            key={status}
                                        >
                                            {status}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <Status value={student.status} />
                            )}
                        </td>
                    </tr>
                ))}
                </tbody>
            </table>

            {!records.length && (
                <EmptyState message="No matching student records." />
            )}
        </div>
    );
}


// ========================================
// EDITABLE STUDENT ATTENDANCE
// ========================================

export function LecturerAttendance({
                                       sessions,
                                       clock,
                                       initialId,
                                       onUpdateAttendance
                                   }) {
    const sorted = sortSessions(sessions);

    const [selectedId, setSelectedId] = useState(
        initialId ??
        sorted.find(item => isSessionActive(item, clock))?.id ??
        sorted[0]?.id
    );

    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState("All");
    const [feedback, setFeedback] = useState("");

    const session = sorted.find(item => item.id === selectedId)
        ?? sorted[0];

    if (!session) {
        return (
            <div className="page">
                <PageHeading title="Student attendance" />
                <EmptyState message="No attendance sessions available." />
            </div>
        );
    }

    const stats = getAttendanceStats(session.records);

    const records = session.records.filter(student => {
        const matchesFilter =
            filter === "All" || student.status === filter;

        const searchable =
            `${student.name} ${student.matric}`.toLowerCase();

        return matchesFilter &&
            searchable.includes(query.trim().toLowerCase());
    });

    function updateStatus(matric, status) {
        const updated = onUpdateAttendance(
            session.id,
            matric,
            status
        );

        setFeedback(
            updated
                ? "Attendance record updated."
                : "Unable to update attendance."
        );
    }

    return (
        <div className="page">
            <PageHeading
                title="Student attendance"
                subtitle="Manage, mark and review your students' attendance."
            />

            <section className="panel">
                <SessionPicker
                    sessions={sorted}
                    selectedId={session.id}
                    clock={clock}
                    onChange={id => {
                        setSelectedId(id);
                        setFilter("All");
                        setFeedback("");
                    }}
                />

                {isSessionActive(session, clock) && <LiveBadge />}
            </section>

            <div className="four-column">
                <Metric
                    label="Present"
                    value={stats.present}
                    tone="green-text"
                />

                <Metric
                    label="Absent"
                    value={stats.absent}
                    tone="red-text"
                />

                <Metric
                    label="Pending review"
                    value={stats.pending}
                    tone="orange-text"
                />

                <Metric
                    label="Not marked"
                    value={stats.unmarked}
                />
            </div>

            <section className="panel">
                <PanelHeading title="Attendance records" />

                <div className="toolbar">
                    <Filters
                        items={["All", ...ATTENDANCE_STATUSES]}
                        value={filter}
                        onChange={setFilter}
                    />

                    <label className="search-field">
                        <Search size={18} />

                        <input
                            placeholder="Name or matric number"
                            aria-label="Search students"
                            value={query}
                            onChange={event =>
                                setQuery(event.target.value)
                            }
                        />
                    </label>
                </div>

                <StudentRecordsTable
                    records={records}
                    onChange={updateStatus}
                />

                {feedback && (
                    <p className="feedback" role="status">
                        {feedback}
                    </p>
                )}
            </section>
        </div>
    );
}


// ========================================
// ATTENDANCE REPORTS
// ========================================

export function LecturerReports({
                                    lecturer = lecturerProfile,
                                    sessions,
                                    clock
                                }) {
    const completed = sortSessions(
        sessions.filter(item => !isSessionActive(item, clock))
    );

    const [selectedId, setSelectedId] = useState(
        completed[0]?.id
    );

    const session = completed.find(
        item => item.id === selectedId
    ) ?? completed[0];

    if (!session) {
        return (
            <div className="page">
                <PageHeading title="Attendance reports" />
                <EmptyState message="No completed sessions available." />
            </div>
        );
    }

    const course = getCourse(session.code);
    const stats = getAttendanceStats(session.records);

    function exportReport() {
        const rows = [
            ["UniAttend Attendance Report"],
            ["Course", session.code, course?.name],
            ["Lecturer", lecturer.name],
            ["Date", formatDate(session.date)],
            ["Time", formatTimeRange(session)],
            ["Attendance rate", formatRate(stats.rate)],
            [],
            ["Matric Number", "Student Name", "Status"],
            ...session.records.map(student => [
                student.matric,
                student.name,
                student.status
            ])
        ];

        downloadCSV(
            `${session.code}-${session.date}-${session.start.replace(":", "")}.csv`,
            rows
        );
    }

    return (
        <div className="page">
            <div className="no-print">
                <PageHeading
                    title="Attendance reports"
                    subtitle="Generate and download your class attendance records."
                />
            </div>

            <section className="panel no-print">
                <SessionPicker
                    sessions={completed}
                    selectedId={session.id}
                    onChange={setSelectedId}
                    clock={clock}
                />

                <div className="button-group">
                    <button
                        className="primary-button"
                        onClick={exportReport}
                    >
                        <Download size={18} />
                        Export CSV
                    </button>

                    <button
                        className="secondary-button"
                        onClick={() => window.print()}
                    >
                        <Printer size={18} />
                        Print / Save PDF
                    </button>
                </div>
            </section>

            <section className="panel report-document">
                <h2>Attendance report</h2>
                <h3>{course?.name}</h3>

                <p className="muted">
                    {session.code}
                    {" · "}
                    {formatDate(session.date)}
                    {" · "}
                    {formatTimeRange(session)}
                </p>

                <p>Lecturer: {lecturer.name}</p>

                <div className="summary-strip">
                    <div>
                        <strong>{stats.total}</strong>
                        <span>Students</span>
                    </div>

                    <div>
                        <strong>{stats.present}</strong>
                        <span>Present</span>
                    </div>

                    <div>
                        <strong>{stats.absent}</strong>
                        <span>Absent</span>
                    </div>

                    <div>
                        <strong>{stats.pending}</strong>
                        <span>Pending</span>
                    </div>

                    <div>
                        <strong>{stats.unmarked}</strong>
                        <span>Unmarked</span>
                    </div>

                    <div>
                        <strong>{formatRate(stats.rate)}</strong>
                        <span>Attendance</span>
                    </div>
                </div>

                <StudentRecordsTable records={session.records} />
            </section>
        </div>
    );
}