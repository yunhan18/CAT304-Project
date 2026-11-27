import {
    coursesData,
    timetableData,
    studentProfile,
    initialSessions,
    initialNotifications,
    createRecords
} from "../data/portalData";


// ========================================
// CONSTANTS
// ========================================

const TIME_ZONE = "Asia/Kuala_Lumpur";

const weekDays = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
];

export const SESSION_KEY = "uniattend.sessions.v3";

export const NOTIFICATION_KEY =
    "uniattend.notifications.v3";

export const ATTENDANCE_METHODS = [
    "Facial recognition",
    "Facial recognition + location",
    "Manual verification"
];


// ========================================
// COURSE INFORMATION
// ========================================

export function getCourse(code) {
    return coursesData.find(
        course => course.code === code
    );
}


// ========================================
// DATE AND TIME UTILITIES
// ========================================

export function toMinutes(time) {
    const [hour, minute] = time.split(":").map(Number);

    return hour * 60 + minute;
}

export function getCampusClock(now = new Date()) {
    const formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: TIME_ZONE,
        weekday: "long",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    });

    const parts = Object.fromEntries(
        formatter.formatToParts(now)
            .map(part => [part.type, part.value])
    );

    return {
        day: parts.weekday,

        minutes:
            Number(parts.hour) * 60 +
            Number(parts.minute),

        dateKey:
            `${parts.year}-${parts.month}-${parts.day}`,

        dateLabel: new Intl.DateTimeFormat("en-GB", {
            timeZone: TIME_ZONE,
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        }).format(now),

        timeLabel:
            formatTime(`${parts.hour}:${parts.minute}`)
    };
}

export function formatTime(time) {
    const [hour, minute] = time.split(":").map(Number);

    const period = hour >= 12 ? "PM" : "AM";

    return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${period}`;
}

export function formatTimeRange(item) {
    return `${formatTime(item.start)} – ${formatTime(item.end)}`;
}

export function formatDate(date) {
    const value = date.length === 10
        ? new Date(`${date}T00:00:00+08:00`)
        : new Date(date);

    return new Intl.DateTimeFormat("en-GB", {
        timeZone: TIME_ZONE,
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(value);
}

export function addDays(date, amount) {
    const value = new Date(`${date}T00:00:00Z`);

    value.setUTCDate(
        value.getUTCDate() + amount
    );

    return value.toISOString().slice(0, 10);
}

export function getWeekday(date) {
    const value = new Date(`${date}T00:00:00Z`);

    return weekDays[value.getUTCDay()];
}

export function getWeekStart(date) {
    const value = new Date(`${date}T00:00:00Z`);

    const offset =
        (value.getUTCDay() + 6) % 7;

    return addDays(date, -offset);
}

export function getGreeting(clock) {
    if (clock.minutes < 720) {
        return "Good morning";
    }

    if (clock.minutes < 1080) {
        return "Good afternoon";
    }

    return "Good evening";
}


// ========================================
// CLASS SCHEDULING
// ========================================

export function addScheduledSessions(
    sessions,
    clock,
    numberOfDays = 14
) {
    const result = [...sessions];

    let changed = false;

    for (
        let offset = 0;
        offset < numberOfDays;
        offset++
    ) {
        const date = addDays(
            clock.dateKey,
            offset
        );

        const weekday = getWeekday(date);

        const slots = timetableData.filter(
            item => item.day === weekday
        );

        slots.forEach(slot => {
            const templateKey =
                `${date}-${slot.id}`;

            // Prevent a rescheduled class from being
            // generated again in its original slot.
            const existingTemplate = result.some(
                session =>
                    session.templateKey === templateKey
            );

            if (existingTemplate) {
                return;
            }

            // Preserve matching sessions created
            // using the previous version.
            const existingIndex = result.findIndex(
                session =>
                    !session.templateKey &&
                    session.code === slot.code &&
                    session.date === date &&
                    session.start === slot.start
            );

            if (existingIndex !== -1) {
                const existing = result[existingIndex];

                result[existingIndex] = {
                    ...existing,
                    templateKey,

                    attendance: existing.attendance ?? {
                        enabled: false,
                        method: "Facial recognition",
                        opens: existing.start,
                        closes: existing.end
                    }
                };

                changed = true;

                return;
            }

            // Create a dated class from the
            // recurring timetable template.
            result.push({
                id: `class-${templateKey}`,

                templateKey,

                code: slot.code,
                date,

                start: slot.start,
                end: slot.end,
                location: slot.location,

                attendance: {
                    enabled: false,

                    method: "Facial recognition",

                    opens: slot.start,
                    closes: slot.end,

                    latitude: null,
                    longitude: null,
                    radius: null
                },

                records: createRecords()
            });

            changed = true;
        });
    }

    return changed ? result : sessions;
}

export function getTodayClasses(schedule, clock) {
    return schedule
        .filter(
            item => item.date === clock.dateKey
        )
        .sort(
            (a, b) => a.start.localeCompare(b.start)
        );
}

export function getNextClass(schedule, clock) {
    const upcoming = schedule
        .filter(
            item => !hasSessionStarted(item, clock)
        )
        .sort((a, b) =>
            `${a.date} ${a.start}`.localeCompare(
                `${b.date} ${b.start}`
            )
        );

    const next = upcoming[0];

    if (!next) {
        return null;
    }

    const dayOffset = Math.round(
        (
            Date.parse(next.date) -
            Date.parse(clock.dateKey)
        ) / 86400000
    );

    return {
        ...next,

        day: getWeekday(next.date),

        dayOffset
    };
}

export function sortSessions(sessions) {
    return [...sessions].sort((a, b) =>
        `${b.date} ${b.start}`.localeCompare(
            `${a.date} ${a.start}`
        )
    );
}


// ========================================
// CLASS SESSION STATUS
// ========================================

export function hasSessionStarted(session, clock) {
    if (!session) {
        return false;
    }

    return (
        session.date < clock.dateKey ||
        (
            session.date === clock.dateKey &&
            clock.minutes >= toMinutes(session.start)
        )
    );
}

export function isSessionActive(session, clock) {
    return Boolean(
        session &&
        session.date === clock.dateKey &&
        clock.minutes >= toMinutes(session.start) &&
        clock.minutes < toMinutes(session.end)
    );
}

export function isSessionEnded(session, clock) {
    if (!session) {
        return false;
    }

    return (
        session.date < clock.dateKey ||
        (
            session.date === clock.dateKey &&
            clock.minutes >= toMinutes(session.end)
        )
    );
}

export function getSessionPhase(session, clock) {
    if (isSessionEnded(session, clock)) {
        return "Ended";
    }

    if (isSessionActive(session, clock)) {
        return "In progress";
    }

    return "Upcoming";
}

// Compatibility with older timetable utilities.
export function isClassActive(item, clock) {
    if (!item) {
        return false;
    }

    if (item.date) {
        return isSessionActive(item, clock);
    }

    return (
        item.day === clock.day &&
        clock.minutes >= toMinutes(item.start) &&
        clock.minutes < toMinutes(item.end)
    );
}


// ========================================
// ATTENDANCE WINDOW
// ========================================

export function isAttendanceOpen(session, clock) {
    const config = session?.attendance;

    if (
        !session ||
        !config?.enabled ||
        !isSessionActive(session, clock)
    ) {
        return false;
    }

    return (
        clock.minutes >= toMinutes(config.opens) &&
        clock.minutes < toMinutes(config.closes)
    );
}

export function getStudentStatus(session) {
    return session?.records.find(
        student =>
            student.matric === studentProfile.matric
    )?.status ?? "Not marked";
}

export function canTakeAttendance(session, clock) {
    if (!isAttendanceOpen(session, clock)) {
        return false;
    }

    const student = session.records.find(
        item => item.matric === studentProfile.matric
    );

    if (!student) {
        return false;
    }

    return (
        student.status === "Not marked" ||
        student.status === "Absent"
    );
}

export function getAttendanceMessage(session, clock) {
    if (!session) {
        return "Attendance session unavailable.";
    }

    const status = getStudentStatus(session);

    if (status === "Present") {
        return "Your attendance has been recorded.";
    }

    if (status === "Pending Review") {
        return "Your attendance is awaiting lecturer review.";
    }

    if (isSessionEnded(session, clock)) {
        return "This class has ended.";
    }

    const config = session.attendance;

    if (!config?.enabled) {
        return "Attendance has not been enabled by your lecturer.";
    }

    if (!hasSessionStarted(session, clock)) {
        return `Attendance opens at ${formatTime(
            config.opens
        )} on ${formatDate(session.date)}.`;
    }

    if (
        clock.minutes < toMinutes(config.opens)
    ) {
        return `Attendance opens at ${formatTime(
            config.opens
        )}.`;
    }

    if (
        clock.minutes >= toMinutes(config.closes)
    ) {
        return "The attendance window has closed.";
    }

    return "Attendance is currently open.";
}


// ========================================
// ATTENDANCE STATISTICS
// ========================================

export function getAttendanceStats(records) {
    const present = records.filter(
        item => item.status === "Present"
    ).length;

    const absent = records.filter(
        item => item.status === "Absent"
    ).length;

    const pending = records.filter(
        item => item.status === "Pending Review"
    ).length;

    const unmarked = records.filter(
        item => item.status === "Not marked"
    ).length;

    const assessed = present + absent;

    return {
        present,
        absent,
        pending,
        unmarked,
        assessed,

        total: records.length,

        rate: assessed
            ? Math.round(
                present / assessed * 100
            )
            : null
    };
}

export function getStudentStats(sessions, clock) {
    // Upcoming and ongoing classes do not affect
    // historical attendance statistics.
    const records = sessions
        .filter(
            session => isSessionEnded(session, clock)
        )
        .map(session => ({
            status: getStudentStatus(session)
        }));

    return getAttendanceStats(records);
}

export function formatRate(rate) {
    return rate === null
        ? "—"
        : `${rate}%`;
}


// ========================================
// CLASS CONFIGURATION VALIDATION
// ========================================

export function validateClass(
    data,
    sessions,
    editingId = null
) {
    const validTime = value =>
        /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

    if (
        !getCourse(data.code) ||
        !data.date ||
        !data.location?.trim()
    ) {
        return "Complete all class details.";
    }

    const dateValue = new Date(
        `${data.date}T00:00:00Z`
    );

    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
        !Number.isFinite(dateValue.getTime()) ||
        dateValue.toISOString().slice(0, 10) !== data.date
    ) {
        return "Select a valid class date.";
    }

    if (!data.attendance) {
        return "Configure the attendance settings.";
    }

    const {
        opens,
        closes,
        method,
        latitude,
        longitude,
        radius
    } = data.attendance;

    if (
        !validTime(data.start) ||
        !validTime(data.end) ||
        !validTime(opens) ||
        !validTime(closes)
    ) {
        return "Enter valid class and attendance times.";
    }

    if (data.start >= data.end) {
        return "Class ending time must be after its starting time.";
    }

    if (opens >= closes) {
        return "Attendance closing time must be after opening time.";
    }

    if (
        opens < data.start ||
        closes > data.end
    ) {
        return "The attendance window must be within the class duration.";
    }

    if (!ATTENDANCE_METHODS.includes(method)) {
        return "Select a valid attendance method.";
    }

    if (method === "Facial recognition + location") {
        if (
            latitude === "" ||
            latitude == null ||
            longitude === "" ||
            longitude == null ||
            !Number.isFinite(Number(latitude)) ||
            !Number.isFinite(Number(longitude)) ||
            Math.abs(Number(latitude)) > 90 ||
            Math.abs(Number(longitude)) > 180 ||
            !Number.isInteger(Number(radius)) ||
            Number(radius) <= 0
        ) {
            return "Enter valid location coordinates and radius.";
        }
    }

    // The current sample student roster is shared
    // across all courses, so prevent overlapping classes.
    const overlapping = sessions.some(session =>
        session.id !== editingId &&
        session.date === data.date &&
        data.start < session.end &&
        data.end > session.start
    );

    if (overlapping) {
        return "This class overlaps another scheduled class.";
    }

    return null;
}


// ========================================
// LOCAL STORAGE
// ========================================

function loadArray(key, fallback) {
    try {
        const saved = JSON.parse(
            localStorage.getItem(key)
        );

        return Array.isArray(saved)
            ? saved
            : fallback;

    } catch {
        return fallback;
    }
}

export function loadSessions() {
    return loadArray(
        SESSION_KEY,
        initialSessions
    );
}

export function loadNotifications() {
    return loadArray(
        NOTIFICATION_KEY,
        initialNotifications
    );
}

export function saveData(key, value) {
    try {
        localStorage.setItem(
            key,
            JSON.stringify(value)
        );

        return true;

    } catch {
        return false;
    }
}


// ========================================
// REPORT EXPORT
// ========================================

export function downloadCSV(filename, rows) {
    const csv = rows.map(row =>
        row.map(value => {
            let text = String(value ?? "");

            // Prevent spreadsheet formula injection.
            if (/^[=+\-@\t\r\n]/.test(text)) {
                text = "'" + text;
            }

            return `"${text.replace(/"/g, '""')}"`;
        }).join(",")
    ).join("\r\n");

    const blob = new Blob(
        ["\uFEFF", csv],
        {
            type: "text/csv;charset=utf-8;"
        }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(
        () => URL.revokeObjectURL(url),
        1000
    );
}