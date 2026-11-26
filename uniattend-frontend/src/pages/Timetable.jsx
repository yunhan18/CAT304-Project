import { useState } from "react";

import {
    CalendarDays,
    Clock3,
    MapPin,
    UserRound,
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    X
} from "lucide-react";

import {
    getCourse,
    getWeekStart,
    getWeekday,
    addDays,
    toMinutes,
    formatDate,
    formatTime,
    formatTimeRange,
    hasSessionStarted,
    isSessionActive,
    isAttendanceOpen
} from "../utils/portal";

import {
    PageHeading,
    LiveBadge
} from "../components/PortalUI";


const HOUR_HEIGHT = 88;


// ========================================
// CALENDAR EVENT
// ========================================

function CalendarEvent({
                           item,
                           startHour,
                           onClick
                       }) {
    const course = getCourse(item.code);

    const top =
        (
            toMinutes(item.start) -
            startHour * 60
        ) / 60 * HOUR_HEIGHT;

    const height =
        (
            toMinutes(item.end) -
            toMinutes(item.start)
        ) / 60 * HOUR_HEIGHT;

    return (
        <button
            className={`calendar-event ${
                course?.accent ?? "purple"
            }`}

            style={{
                top,
                height
            }}

            onClick={() => onClick(item.id)}

            aria-label={
                `${course?.name}, ${formatTimeRange(item)}`
            }

            title={
                `${course?.name} · ${formatTimeRange(item)}`
            }
        >
            <small>{item.code}</small>

            <strong>{course?.name}</strong>

            <span>
                <MapPin size={12} />

                {item.location || "Venue unavailable"}
                {" · "}
                {item.start}–{item.end}
            </span>
        </button>
    );
}


// ========================================
// CLASS DETAILS
// ========================================

function ClassDetails({
                          session,
                          role,
                          clock,
                          onClose,
                          onOpenAttendance
                      }) {
    const course = getCourse(session.code);

    const config = session.attendance;

    const active = isSessionActive(
        session,
        clock
    );

    return (
        <section className="panel">
            <div className="panel-heading">
                <div>
                    <p className="muted">
                        {session.code}
                    </p>

                    <h2>{course?.name}</h2>
                </div>

                <div className="button-group">
                    {active && <LiveBadge />}

                    <button
                        className="icon-button"
                        aria-label="Close class details"
                        onClick={onClose}
                    >
                        <X size={20} />
                    </button>
                </div>
            </div>

            <div className="detail-meta">
                <span>
                    <CalendarDays size={18} />

                    {getWeekday(session.date)}
                    {", "}
                    {formatDate(session.date)}
                </span>

                <span>
                    <Clock3 size={18} />
                    {formatTimeRange(session)}
                </span>

                <span>
                    <MapPin size={18} />

                    {session.location ||
                        "Venue unavailable"}
                </span>

                <span>
                    <UserRound size={18} />
                    {course?.lecturer}
                </span>
            </div>

            {config && (
                <div className="managed-settings">
                    <div>
                        <span>Attendance window</span>

                        <strong>
                            {config.enabled
                                ? `${formatTime(
                                    config.opens
                                )} – ${formatTime(
                                    config.closes
                                )}`
                                : "Not enabled"}
                        </strong>
                    </div>

                    <div>
                        <span>Verification method</span>

                        <strong>
                            {config.method}
                        </strong>
                    </div>

                    <div>
                        <span>Attendance status</span>

                        <strong className={
                            isAttendanceOpen(
                                session,
                                clock
                            )
                                ? "green-text"
                                : "muted"
                        }>
                            {isAttendanceOpen(
                                session,
                                clock
                            )
                                ? "Open"
                                : "Closed"}
                        </strong>
                    </div>
                </div>
            )}

            <button
                className="text-button"

                onClick={() =>
                    onOpenAttendance(
                        session.code,
                        session.id
                    )
                }
            >
                {role === "lecturer" &&
                !hasSessionStarted(
                    session,
                    clock
                )
                    ? "Configure class"
                    : "View attendance records"}

                <ArrowRight size={17} />
            </button>
        </section>
    );
}


// ========================================
// TIMETABLE PAGE
// ========================================

export default function Timetable({
                                      schedule,
                                      clock,
                                      role,
                                      onOpenAttendance
                                  }) {
    const [weekOffset, setWeekOffset] = useState(0);

    const [selectedDate, setSelectedDate] =
        useState(null);

    const [selectedClassId, setSelectedClassId] =
        useState(null);


    // Determine the current displayed week.

    const weekStart = addDays(
        getWeekStart(clock.dateKey),
        weekOffset * 7
    );

    const weekEnd = addDays(
        weekStart,
        6
    );

    const weekDates = Array.from(
        { length: 7 },

        (_, index) =>
            addDays(weekStart, index)
    );


    // Show Monday to Friday by default.
    // Include weekends when classes are scheduled.

    const availableDays = weekDates.filter(
        (date, index) =>
            index < 5 ||
            date === clock.dateKey ||
            schedule.some(
                item => item.date === date
            )
    );

    const visibleDates =
        selectedDate &&
        weekDates.includes(selectedDate)
            ? [selectedDate]
            : availableDays;


    // Retrieve classes belonging to the visible dates.

    const visibleClasses = schedule.filter(
        item => visibleDates.includes(item.date)
    );


    // Adjust the time axis automatically.

    const startHour = Math.min(
        8,

        ...visibleClasses.map(item =>
            Math.floor(
                toMinutes(item.start) / 60
            )
        )
    );

    const endHour = Math.max(
        19,

        ...visibleClasses.map(item =>
            Math.ceil(
                toMinutes(item.end) / 60
            )
        )
    );

    const hours = Array.from(
        {
            length: endHour - startHour
        },

        (_, index) => startHour + index
    );

    const calendarHeight =
        hours.length * HOUR_HEIGHT;


    // Calculate the current-time indicator position.

    const timeLinePosition =
        (
            clock.minutes -
            startHour * 60
        ) / 60 * HOUR_HEIGHT;

    const showTimeLine =
        timeLinePosition >= 0 &&
        timeLinePosition < calendarHeight;


    // Build the course colour legend.

    const courseCodes = [
        ...new Set(
            visibleClasses.map(item => item.code)
        )
    ];


    // Retrieve the latest version of the selected class.

    const selectedClass = schedule.find(
        item =>
            item.id === selectedClassId &&
            visibleDates.includes(item.date)
    );


    // ========================================
    // CALENDAR NAVIGATION
    // ========================================

    function changeWeek(amount) {
        setWeekOffset(
            previous => previous + amount
        );

        setSelectedDate(null);
        setSelectedClassId(null);
    }

    function selectDate(date) {
        setSelectedDate(date);
        setSelectedClassId(null);
    }

    function showToday() {
        setWeekOffset(0);
        setSelectedDate(clock.dateKey);
        setSelectedClassId(null);
    }


    // ========================================
    // PAGE CONTENT
    // ========================================

    return (
        <div className="page">
            <PageHeading
                title="Timetable"

                subtitle={
                    role === "lecturer"
                        ? "Manage your teaching schedule."
                        : "View your scheduled classes."
                }
            >
                <button
                    className="secondary-button"
                    onClick={showToday}
                >
                    <CalendarDays size={18} />
                    Today
                </button>
            </PageHeading>


            {/* Week navigation */}

            <div className="toolbar">
                <div className="week-navigation">
                    <button
                        className="icon-button"

                        onClick={() =>
                            changeWeek(-1)
                        }

                        aria-label="Previous week"
                    >
                        <ChevronLeft size={20} />
                    </button>

                    <strong>
                        {formatDate(weekStart)}
                        {" – "}
                        {formatDate(weekEnd)}
                    </strong>

                    <button
                        className="icon-button"

                        onClick={() =>
                            changeWeek(1)
                        }

                        aria-label="Next week"
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>

                <span className="muted">
                    GMT+8 · {clock.timeLabel}
                </span>
            </div>


            {/* Weekly and daily view filters */}

            <div className="calendar-tabs">
                <button
                    className={
                        !selectedDate ? "active" : ""
                    }

                    aria-pressed={!selectedDate}

                    onClick={() =>
                        selectDate(null)
                    }
                >
                    Full week
                </button>

                {availableDays.map(date => (
                    <button
                        key={date}

                        className={
                            selectedDate === date
                                ? "active"
                                : ""
                        }

                        aria-pressed={
                            selectedDate === date
                        }

                        onClick={() =>
                            selectDate(date)
                        }
                    >
                        {getWeekday(date).slice(0, 3)}
                    </button>
                ))}
            </div>


            {/* Selected class information */}

            {selectedClass && (
                <ClassDetails
                    session={selectedClass}
                    role={role}
                    clock={clock}

                    onClose={() =>
                        setSelectedClassId(null)
                    }

                    onOpenAttendance={onOpenAttendance}
                />
            )}


            {/* Digital timetable */}

            <section className="calendar-container">
                <div className="calendar-scroll">
                    <div
                        className={`calendar-grid ${
                            visibleDates.length === 1
                                ? "single-day"
                                : ""
                        }`}

                        style={{
                            gridTemplateColumns:
                                `78px repeat(${visibleDates.length}, minmax(0, 1fr))`,

                            "--hour-height":
                                `${HOUR_HEIGHT}px`
                        }}
                    >

                        {/* Timezone heading */}

                        <div className="calendar-corner">
                            GMT+8
                        </div>


                        {/* Calendar day headings */}

                        {visibleDates.map(date => (
                            <div
                                key={date}

                                className={`calendar-day-heading ${
                                    date === clock.dateKey
                                        ? "today"
                                        : ""
                                }`}
                            >
                                <strong>
                                    {getWeekday(date)}
                                </strong>

                                <span>
                                    {formatDate(date)}
                                </span>
                            </div>
                        ))}


                        {/* Time axis */}

                        <div
                            className="calendar-hours"

                            style={{
                                height: calendarHeight
                            }}
                        >
                            {hours.map((hour, index) => (
                                <span
                                    key={hour}

                                    style={{
                                        top:
                                            index *
                                            HOUR_HEIGHT
                                    }}
                                >
                                    {String(hour).padStart(2, "0")}
                                    :00
                                </span>
                            ))}
                        </div>


                        {/* Calendar columns */}

                        {visibleDates.map(date => {
                            const classes = visibleClasses.filter(
                                item => item.date === date
                            );

                            return (
                                <div
                                    key={date}

                                    className={`calendar-day ${
                                        date === clock.dateKey
                                            ? "today"
                                            : ""
                                    }`}

                                    style={{
                                        height: calendarHeight
                                    }}
                                >

                                    {/* Scheduled class blocks */}

                                    {classes.map(item => (
                                        <CalendarEvent
                                            key={item.id}
                                            item={item}
                                            startHour={startHour}

                                            onClick={
                                                setSelectedClassId
                                            }
                                        />
                                    ))}


                                    {/* Current time indicator */}

                                    {date === clock.dateKey &&
                                        showTimeLine && (
                                            <div
                                                className="current-time-line"

                                                style={{
                                                    top:
                                                    timeLinePosition
                                                }}
                                            />
                                        )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>


            {/* Course colour legend */}

            <div className="calendar-legend">
                {courseCodes.map(code => {
                    const course = getCourse(code);

                    return (
                        <span key={code}>
                            <i
                                className={`course-dot ${
                                    course?.accent ??
                                    "purple"
                                }`}
                            />

                            {code}
                            {" · "}
                            {course?.name}
                        </span>
                    );
                })}
            </div>
        </div>
    );
}