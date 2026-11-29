import { useState } from "react";

import {
    ArrowRight,
    ArrowLeft,
    Clock3,
    MapPin,
    ScanFace,
    Search,
    Bell,
    CheckCheck,
    AlertTriangle
} from "lucide-react";

import {
    studentProfile,
    ATTENDANCE_TARGET,
    ATTENDANCE_STATUSES
} from "../data/portalData";

import {
    getCourse,
    getCampusClock,
    getGreeting,
    getTodayClasses,
    getNextClass,
    getStudentStats,
    getStudentStatus,
    getSessionPhase,
    getAttendanceMessage,
    hasSessionStarted,
    isSessionActive,
    canTakeAttendance,
    formatTime,
    formatTimeRange,
    formatDate,
    formatRate,
    sortSessions
} from "../utils/portal";

import {
    PageHeading,
    PanelHeading,
    Metric,
    RateBar,
    Status,
    LiveBadge,
    EmptyState,
    Filters
} from "../components/PortalUI";


// ========================================
// SHARED ATTENDANCE BUTTON
// ========================================

function TakeAttendanceButton({
                                  session,
                                  studentMatric = studentProfile.matric,
                                  navigate,
                                  className = "primary-button",
                                  showArrow = false
                              }) {
    function handleClick() {
        // Recheck the actual time when clicked.
        if (
            canTakeAttendance(
                session,
                getCampusClock(),
                studentMatric
            )
        ) {
            navigate(
                "Take Attendance",
                session.id
            );
        }
    }

    return (
        <button
            className={className}
            onClick={handleClick}
        >
            <ScanFace size={19} />

            Take attendance

            {showArrow && (
                <ArrowRight size={18} />
            )}
        </button>
    );
}


// ========================================
// CURRENT / UPCOMING CLASS CARD
// ========================================

function ClassFocusCard({
                            session,
                            student = studentProfile,
                            clock,
                            navigate
                        }) {
    const course = getCourse(session.code);

    const active = isSessionActive(
        session,
        clock
    );

    const available = canTakeAttendance(
        session,
        clock,
        student.matric
    );

    const config = session.attendance;

    const status = getStudentStatus(session, student.matric);

    const dayLabel = active ||
    session.date === clock.dateKey
        ? "Today"
        : session.dayOffset === 1
            ? "Tomorrow"
            : formatDate(session.date);

    return (
        <section className="focus-card">
            <div className="focus-top">
                {active ? (
                    <LiveBadge />
                ) : (
                    <span>Upcoming class</span>
                )}

                <span>{session.code}</span>
            </div>

            <h2>{course?.name}</h2>

            <div className="focus-meta">
                <span>
                    <Clock3 size={18} />
                    {formatTimeRange(session)}
                </span>

                <span>
                    <MapPin size={18} />

                    {session.location ||
                        "Venue unavailable"}
                </span>
            </div>

            <p>
                {course?.lecturer}
                {" · "}
                {dayLabel}
            </p>

            {config?.enabled && (
                <p>
                    Attendance window:
                    {" "}
                    {formatTime(config.opens)}
                    {" – "}
                    {formatTime(config.closes)}
                </p>
            )}

            <div className="focus-footer">
                {available ? (
                    <TakeAttendanceButton
                        session={session}
                        studentMatric={student.matric}
                        navigate={navigate}
                        className="check-in-button"
                        showArrow
                    />
                ) : (
                    <>
                        {active &&
                            (
                                status === "Present" ||
                                status === "Pending Review"
                            ) && (
                                <Status value={status} />
                            )}

                        <p>
                            {getAttendanceMessage(
                                session,
                                clock,
                                student.matric
                            )}
                        </p>
                    </>
                )}
            </div>
        </section>
    );
}


// ========================================
// STUDENT DASHBOARD
// ========================================

export function StudentDashboard({
                                     student = studentProfile,
                                     courses,
                                     schedule,
                                     sessions,
                                     notifications,
                                     clock,
                                     navigate
                                 }) {
    const todayClasses = getTodayClasses(
        schedule,
        clock
    );

    const activeSessions = sessions.filter(
        session => isSessionActive(
            session,
            clock
        )
    );

    const nextClass = getNextClass(
        schedule,
        clock
    );

    const stats = getStudentStats(
        sessions,
        clock,
        student.matric
    );

    const atRisk = courses.filter(course => {
        const courseSessions = sessions.filter(
            item => item.code === course.code
        );

        const result = getStudentStats(
            courseSessions,
            clock,
            student.matric
        );

        return (
            result.rate !== null &&
            result.rate < ATTENDANCE_TARGET
        );
    });

    const latestNotification = notifications.find(
        item => !item.read
    );


    return (
        <div className="page">

            {/* Greeting */}

            <PageHeading
                title={
                    `${getGreeting(clock)}, ${student.displayName ?? student.name}.`
                }

                subtitle={clock.dateLabel}
            />


            {/* Current or upcoming classes */}

            {activeSessions.length > 0 ? (
                activeSessions.map(session => (
                    <ClassFocusCard
                        key={session.id}
                        session={session}
                        student={student}
                        clock={clock}
                        navigate={navigate}
                    />
                ))
            ) : nextClass ? (
                <ClassFocusCard
                    session={nextClass}
                    student={student}
                    clock={clock}
                    navigate={navigate}
                />
            ) : (
                <section className="panel">
                    <EmptyState
                        message="No upcoming classes."
                    />
                </section>
            )}


            <div className="two-column">

                {/* Attendance overview */}

                <section className="panel">
                    <PanelHeading
                        title="Attendance standing"

                        action="View records"

                        onClick={() =>
                            navigate("Attendance")
                        }
                    />

                    <div className="large-number">
                        {formatRate(stats.rate)}
                    </div>

                    <div className="progress-track">
                        <div
                            className="progress-fill"

                            style={{
                                width:
                                    `${stats.rate ?? 0}%`
                            }}
                        />
                    </div>

                    <p className="muted">
                        {stats.present}
                        {" of "}
                        {stats.assessed}
                        {" assessed sessions attended"}
                    </p>

                    {atRisk.length > 0 && (
                        <button
                            className="warning-box"

                            onClick={() =>
                                navigate(
                                    "Attendance",
                                    atRisk[0].code
                                )
                            }
                        >
                            <AlertTriangle size={18} />

                            <span>
                                {atRisk.length}
                                {" "}
                                {atRisk.length === 1
                                    ? "course"
                                    : "courses"}
                                {" below the "}
                                {ATTENDANCE_TARGET}%
                                {" attendance target"}
                            </span>

                            <ArrowRight size={17} />
                        </button>
                    )}

                    {stats.assessed > 0 &&
                        atRisk.length === 0 && (
                            <p className="green-text">
                                Your assessed courses
                                are on track.
                            </p>
                        )}

                    {stats.assessed === 0 && (
                        <p className="muted">
                            No assessed attendance
                            records yet.
                        </p>
                    )}
                </section>


                {/* Today's schedule */}

                <section className="panel">
                    <PanelHeading
                        title="Today's schedule"

                        action="Timetable"

                        onClick={() =>
                            navigate("Timetable")
                        }
                    />

                    <div className="large-number">
                        {String(
                            todayClasses.length
                        ).padStart(2, "0")}
                    </div>

                    <p className="muted">
                        Scheduled classes today
                    </p>

                    {todayClasses.map(item => {
                        const course = getCourse(
                            item.code
                        );

                        const phase = getSessionPhase(
                            item,
                            clock
                        );

                        return (
                            <div
                                className="schedule-list-row"
                                key={item.id}
                            >
                                <span
                                    className={`course-dot ${
                                        course?.accent ??
                                        "purple"
                                    }`}
                                />

                                <div className="grow">
                                    <strong>
                                        {course?.name}
                                    </strong>

                                    <p className="muted">
                                        {item.location ||
                                            "Venue unavailable"}
                                    </p>

                                    {phase === "In progress"
                                        ? <LiveBadge />
                                        : (
                                            <p className="muted">
                                                {phase}
                                            </p>
                                        )}
                                </div>

                                <span>
                                    {formatTimeRange(item)}
                                </span>
                            </div>
                        );
                    })}

                    {!todayClasses.length && (
                        <p className="muted">
                            Your schedule is clear today.
                        </p>
                    )}
                </section>
            </div>


            {/* Latest unread announcement */}

            <section className="panel">
                <PanelHeading
                    title="Latest update"

                    action="Open inbox"

                    onClick={() =>
                        navigate("Notifications")
                    }
                />

                {latestNotification ? (
                    <button
                        className="update-row"

                        onClick={() =>
                            navigate(
                                "Notifications",
                                latestNotification.id
                            )
                        }
                    >
                        <div className="update-icon">
                            <Bell size={22} />
                        </div>

                        <div className="grow">
                            <strong>
                                {latestNotification.title}
                            </strong>

                            <p className="muted">
                                {latestNotification.course}
                                {" · "}
                                {latestNotification.postedBy}
                            </p>

                            {latestNotification.updatedAt && (
                                <p className="muted">
                                    Updated announcement
                                </p>
                            )}
                        </div>

                        <ArrowRight size={19} />
                    </button>
                ) : (
                    <p className="muted">
                        You're all caught up.
                    </p>
                )}
            </section>
        </div>
    );
}


// ========================================
// COURSE ATTENDANCE HISTORY
// ========================================

function CourseAttendanceHistory({
                                     course,
                                     student = studentProfile,
                                     sessions,
                                     clock,
                                     navigate
                                 }) {
    const [filter, setFilter] = useState("All");

    const courseSessions = sortSessions(
        sessions.filter(
            item =>
                item.code === course.code &&
                hasSessionStarted(item, clock)
        )
    );

    const stats = getStudentStats(
        courseSessions,
        clock,
        student.matric
    );

    const filtered = courseSessions.filter(
        session => {
            if (filter === "All") {
                return true;
            }

            if (filter === "In progress") {
                return isSessionActive(
                    session,
                    clock
                );
            }

            return getStudentStatus(session, student.matric) === filter;
        }
    );


    return (
        <div className="page">
            <button
                className="text-button"

                onClick={() =>
                    navigate("Attendance")
                }
            >
                <ArrowLeft size={18} />
                All courses
            </button>

            <PageHeading
                title={course.name}

                subtitle={
                    `${course.code} · ${course.lecturer}`
                }
            />


            {/* Attendance statistics */}

            <div className="three-column">
                <Metric
                    label="Attendance rate"
                    value={formatRate(stats.rate)}

                    tone={
                        stats.rate !== null &&
                        stats.rate < ATTENDANCE_TARGET
                            ? "orange-text"
                            : ""
                    }
                />

                <Metric
                    label="Sessions attended"
                    value={stats.present}
                    tone="green-text"
                />

                <Metric
                    label="Sessions missed"
                    value={stats.absent}
                    tone="red-text"
                />
            </div>


            {/* Session history */}

            <section className="panel">
                <PanelHeading title="Session history" />

                <Filters
                    items={[
                        "All",
                        "In progress",
                        ...ATTENDANCE_STATUSES
                    ]}

                    value={filter}

                    onChange={setFilter}
                />

                <div className="table-scroll">
                    <table className="data-table">
                        <thead>
                        <tr>
                            <th>Date</th>
                            <th>Class time</th>
                            <th>Session status</th>
                            <th>Attendance</th>
                            <th>Action</th>
                        </tr>
                        </thead>

                        <tbody>
                        {filtered.map(session => {
                            const active = isSessionActive(
                                session,
                                clock
                            );

                            const available = canTakeAttendance(
                                session,
                                clock,
                                student.matric
                            );

                            const status =
                                getStudentStatus(session, student.matric);

                            const config =
                                session.attendance;

                            return (
                                <tr
                                    key={session.id}

                                    className={
                                        active
                                            ? "live-row"
                                            : ""
                                    }
                                >

                                    {/* Session date */}

                                    <td>
                                        {formatDate(
                                            session.date
                                        )}

                                        {active && (
                                            <p className="muted">
                                                Today
                                            </p>
                                        )}
                                    </td>


                                    {/* Class and attendance times */}

                                    <td>
                                        {formatTimeRange(
                                            session
                                        )}

                                        {active &&
                                            config?.enabled && (
                                                <p className="muted">
                                                    Attendance:
                                                    {" "}
                                                    {formatTime(
                                                        config.opens
                                                    )}
                                                    {" – "}
                                                    {formatTime(
                                                        config.closes
                                                    )}
                                                </p>
                                            )}
                                    </td>


                                    {/* Class status */}

                                    <td>
                                        {active ? (
                                            <LiveBadge />
                                        ) : (
                                            <span className="muted">
                                                    {getSessionPhase(
                                                        session,
                                                        clock
                                                    )}
                                                </span>
                                        )}
                                    </td>


                                    {/* Student attendance status */}

                                    <td>
                                        <Status
                                            value={status}
                                        />
                                    </td>


                                    {/* Time-restricted action */}

                                    <td>
                                        {available ? (
                                            <TakeAttendanceButton
                                                session={session}
                                                studentMatric={student.matric}
                                                navigate={navigate}
                                            />
                                        ) : active ? (
                                            <span className="muted">
                                                    {getAttendanceMessage(
                                                        session,
                                                        clock,
                                                        student.matric
                                                    )}
                                                </span>
                                        ) : (
                                            <span className="muted">
                                                    —
                                                </span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>
                </div>

                {!filtered.length && (
                    <EmptyState
                        message="No matching attendance sessions."
                    />
                )}
            </section>
        </div>
    );
}


// ========================================
// STUDENT ATTENDANCE OVERVIEW
// ========================================

export function StudentAttendance({
                                      student = studentProfile,
                                      courses,
                                      sessions,
                                      selectedCode,
                                      clock,
                                      navigate
                                  }) {
    const selectedCourse = courses.find(
        item => item.code === selectedCode
    );


    // Display an individual course's history.

    if (selectedCourse) {
        return (
            <CourseAttendanceHistory
                key={selectedCourse.code}
                course={selectedCourse}
                student={student}
                sessions={sessions}
                clock={clock}
                navigate={navigate}
            />
        );
    }


    // Display all enrolled courses.

    return (
        <div className="page">
            <PageHeading
                title="Attendance"

                subtitle={
                    "View your course attendance and session history."
                }
            />

            <section className="panel">
                <PanelHeading title="Enrolled courses" />

                <p className="muted">
                    Attendance target:
                    {" "}
                    {ATTENDANCE_TARGET}%
                </p>

                <div className="table-scroll">
                    <table className="data-table course-table">
                        <thead>
                        <tr>
                            <th>Course</th>
                            <th>Attended</th>
                            <th>Attendance</th>
                            <th>Standing</th>
                            <th />
                        </tr>
                        </thead>

                        <tbody>
                        {courses.map(course => {
                            const courseSessions =
                                sessions.filter(
                                    session =>
                                        session.code ===
                                        course.code
                                );

                            const stats = getStudentStats(
                                courseSessions,
                                clock,
                                student.matric
                            );

                            const activeSessions =
                                courseSessions.filter(
                                    session =>
                                        isSessionActive(
                                            session,
                                            clock
                                        )
                                );

                            const active =
                                activeSessions.length > 0;

                            const warning =
                                stats.rate !== null &&
                                stats.rate <
                                ATTENDANCE_TARGET;

                            return (
                                <tr key={course.code}>

                                    {/* Course details */}

                                    <td>
                                        <div className="course-identity">
                                            <i
                                                className={`course-dot ${
                                                    course.accent
                                                }`}
                                            />

                                            <div>
                                                <small>
                                                    {course.code}
                                                </small>

                                                <strong>
                                                    {course.name}
                                                </strong>

                                                <span>
                                                        {course.lecturer}
                                                    </span>

                                                {active && (
                                                    <LiveBadge />
                                                )}
                                            </div>
                                        </div>
                                    </td>


                                    {/* Number of attended sessions */}

                                    <td>
                                        {stats.present}
                                        /
                                        {stats.assessed}
                                    </td>


                                    {/* Attendance percentage */}

                                    <td>
                                        <RateBar
                                            rate={stats.rate}
                                            warning={warning}
                                        />
                                    </td>


                                    {/* Attendance standing */}

                                    <td>
                                            <span
                                                className={
                                                    warning
                                                        ? "orange-text"
                                                        : stats.rate === null
                                                            ? "muted"
                                                            : "green-text"
                                                }
                                            >
                                                {stats.rate === null
                                                    ? "Not assessed"
                                                    : warning
                                                        ? "Below target"
                                                        : "On track"}
                                            </span>
                                    </td>


                                    {/* Open attendance history */}

                                    <td>
                                        <button
                                            className="icon-button"

                                            aria-label={
                                                `View ${course.name} attendance`
                                            }

                                            onClick={() =>
                                                navigate(
                                                    "Attendance",
                                                    course.code
                                                )
                                            }
                                        >
                                            <ArrowRight size={20} />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>
                </div>

                {!courses.length && (
                    <EmptyState
                        message="No enrolled courses."
                    />
                )}
            </section>
        </div>
    );
}


// ========================================
// STUDENT NOTIFICATIONS
// ========================================

export function StudentNotifications({
                                         notifications,
                                         initialId,
                                         onRead,
                                         onReadAll
                                     }) {
    const [selectedId, setSelectedId] =
        useState(initialId ?? null);

    const [filter, setFilter] =
        useState("All");

    const [query, setQuery] =
        useState("");


    // Retrieve the currently selected notification.

    const selected = notifications.find(
        item => item.id === selectedId
    );


    // Filter and search notifications.

    const filtered = notifications.filter(item => {
        const matchesFilter =
            filter === "All" ||
            (
                filter === "Unread" &&
                !item.read
            ) ||
            item.category === filter;

        const searchable = [
            item.title,
            item.message,
            item.course,
            item.postedBy,
            item.category,
            item.updateType,
            getCourse(item.course)?.name
        ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

        return (
            matchesFilter &&
            searchable.includes(
                query.trim().toLowerCase()
            )
        );
    });


    function openNotification(id) {
        setSelectedId(id);
        onRead(id);
    }

    function changeFilter(value) {
        setFilter(value);
        setSelectedId(null);
    }

    function searchNotifications(value) {
        setQuery(value);
        setSelectedId(null);
    }


    return (
        <div className="page">

            {/* Page heading */}

            <PageHeading
                title="Notifications"
                subtitle="Stay updated with your classes."
            >
                <button
                    className="secondary-button"

                    onClick={onReadAll}

                    disabled={
                        notifications.every(
                            item => item.read
                        )
                    }
                >
                    <CheckCheck size={18} />
                    Mark all as read
                </button>
            </PageHeading>


            {/* Search and category filters */}

            <div className="toolbar">
                <Filters
                    items={[
                        "All",
                        "Unread",
                        "Announcement",
                        "Class Update",
                        "Class Reminder",
                        "Assignment"
                    ]}

                    value={filter}

                    onChange={changeFilter}
                />

                <label className="search-field">
                    <Search size={18} />

                    <input
                        placeholder="Search announcements"

                        aria-label="Search announcements"

                        value={query}

                        onChange={event =>
                            searchNotifications(
                                event.target.value
                            )
                        }
                    />
                </label>
            </div>


            {/* Notification inbox */}

            <div className="inbox">

                {/* Notification list */}

                <section className="inbox-list">
                    <div className="inbox-heading">
                        <h2>Inbox</h2>

                        <span>
                            {filtered.length}
                            {" "}
                            {filtered.length === 1
                                ? "message"
                                : "messages"}
                        </span>
                    </div>

                    {filtered.map(item => (
                        <button
                            key={item.id}

                            className={`message-row
                                ${
                                selectedId === item.id
                                    ? "selected"
                                    : ""
                            }
                                ${
                                !item.read
                                    ? "unread"
                                    : ""
                            }
                            `}

                            onClick={() =>
                                openNotification(item.id)
                            }
                        >

                            {/* Course and notification date */}

                            <div className="message-meta">
                                <span>
                                    {item.course}
                                </span>

                                <span>
                                    {formatDate(
                                        item.updatedAt ??
                                        item.createdAt
                                    )}
                                </span>
                            </div>


                            {/* Notification title */}

                            <strong>
                                {!item.read && (
                                    <i className="unread-dot" />
                                )}

                                {item.title}
                            </strong>


                            {/* Category */}

                            <span className="muted">
                                {item.updateType ??
                                    item.category}
                            </span>


                            {/* Edited announcement indicator */}

                            {item.updatedAt && (
                                <span className="muted">
                                    Edited announcement
                                </span>
                            )}
                        </button>
                    ))}

                    {!filtered.length && (
                        <EmptyState
                            message="No matching notifications."
                        />
                    )}
                </section>


                {/* Notification details */}

                <section className="inbox-detail">
                    {selected ? (
                        <>

                            {/* Notification metadata */}

                            <div className="message-meta">
                                <span className="category-tag">
                                    {selected.updateType ??
                                        selected.category}
                                </span>

                                <span>
                                    {formatDate(
                                        selected.createdAt
                                    )}
                                </span>
                            </div>


                            {/* Notification title */}

                            <h2>{selected.title}</h2>


                            {/* Lecturer and course */}

                            <div className="notification-author">
                                <strong>
                                    {selected.postedBy}
                                </strong>

                                <p className="muted">
                                    {selected.course}
                                    {" · "}
                                    {getCourse(
                                        selected.course
                                    )?.name}
                                </p>

                                {selected.updatedAt && (
                                    <p className="muted">
                                        Updated
                                        {" "}
                                        {formatDate(
                                            selected.updatedAt
                                        )}
                                    </p>
                                )}
                            </div>

                            <hr />


                            {/* Notification message */}

                            <p className="message-body">
                                {selected.message}
                            </p>


                            {/* Read status */}

                            {selected.read && (
                                <span className="green-text">
                                    <CheckCheck size={17} />
                                    {" "}
                                    Read
                                </span>
                            )}
                        </>
                    ) : (
                        <EmptyState
                            message={
                                "Select a notification to read the message."
                            }
                        />
                    )}
                </section>
            </div>
        </div>
    );
}