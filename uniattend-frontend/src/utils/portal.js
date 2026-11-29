import {
    DEFAULT_SEMESTER,
    initialSemesters,
    coursesData,
    timetableData,
    studentProfile,
    initialAccounts,
    initialSessions,
    initialNotifications,
    createRecords
} from "../data/portalData";

let courseCatalog = coursesData;

export function setCourseCatalog(courses) {
    courseCatalog = courses;
}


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

export const ACCOUNTS_KEY = "uniattend.accounts.v1";

export const CURRENT_USER_KEY =
    "uniattend.currentUser.v1";

export const THEME_KEY = "uniattend.theme.v1";

export const ATTENDANCE_METHODS = [
    "Facial recognition",
    "Facial recognition + location",
    "Manual verification"
];

export const COURSE_ACCENTS = [
    "purple",
    "green",
    "orange",
    "blue"
];

export const ALL_DAYS = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday"
];

export const SLOT_FREQUENCIES = [
    "once",
    "weekly",
    "monthly"
];

export const FREQUENCY_LABELS = {
    once: "Once",
    weekly: "Weekly",
    monthly: "Monthly"
};


// ========================================
// COURSE INFORMATION
// ========================================

export function getCourse(code) {
    return courseCatalog.find(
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

export function getSlotIdFromSession(session) {
    if (!session?.templateKey || session.templateKey.length < 12) {
        return null;
    }

    return session.templateKey.slice(11);
}

export function getFirstWeekdayOnOrAfter(fromDate, targetDay) {
    for (let offset = 0; offset < 7; offset++) {
        const candidate = addDays(fromDate, offset);
        if (getWeekday(candidate) === targetDay) {
            return candidate;
        }
    }

    return fromDate;
}

export function addMonthsClamped(startDate, monthOffset) {
    const [year, month, day] = startDate.split("-").map(Number);
    const totalMonths = year * 12 + (month - 1) + monthOffset;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonthIndex = totalMonths % 12;
    const daysInMonth = new Date(
        Date.UTC(nextYear, nextMonthIndex + 1, 0)
    ).getUTCDate();
    const clampedDay = Math.min(day, daysInMonth);

    return `${String(nextYear).padStart(4, "0")}-${String(
        nextMonthIndex + 1
    ).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function getCurrentSemester(
    semesters = initialSemesters,
    dateKey = null
) {
    const list = semesters?.length ? semesters : initialSemesters;
    if (!list.length) return null;

    const sorted = [...list].sort((a, b) =>
        String(a.startDate).localeCompare(String(b.startDate))
    );

    if (!dateKey) {
        return sorted[0];
    }

    const active = sorted.find(
        sem => sem.startDate <= dateKey && dateKey <= sem.endDate
    );
    if (active) return active;

    const upcoming = sorted.find(sem => sem.startDate > dateKey);
    return upcoming ?? sorted[sorted.length - 1];
}

export function getCourseSemester(
    course,
    semesters = initialSemesters,
    fallbackDateKey = null
) {
    const list = semesters?.length ? semesters : initialSemesters;
    if (!list.length) return null;

    if (course?.semester) {
        const matched = list.find(sem => sem.name === course.semester);
        if (matched) return matched;
    }

    return (
        list.find(sem => sem.name === DEFAULT_SEMESTER) ??
        getCurrentSemester(list, fallbackDateKey)
    );
}

export function getEffectiveCourseSemesterName(
    course,
    semesters = initialSemesters,
    fallbackDateKey = null
) {
    return (
        course?.semester ||
        getCourseSemester(course, semesters, fallbackDateKey)?.name ||
        DEFAULT_SEMESTER
    );
}

export function getSlotDatesInSemester(slot, semester) {
    if (
        !slot ||
        !semester?.startDate ||
        !semester?.endDate ||
        semester.startDate > semester.endDate
    ) {
        return [];
    }

    const { startDate: semStart, endDate: semEnd } = semester;
    const frequency = SLOT_FREQUENCIES.includes(slot.frequency)
        ? slot.frequency
        : "weekly";

    let anchorDate;
    if (slot.startDate && /^\d{4}-\d{2}-\d{2}$/.test(slot.startDate)) {
        anchorDate = slot.startDate;
    } else if (slot.day && ALL_DAYS.includes(slot.day)) {
        anchorDate = getFirstWeekdayOnOrAfter(semStart, slot.day);
    } else {
        anchorDate = semStart;
    }

    if (frequency === "once") {
        return anchorDate >= semStart && anchorDate <= semEnd
            ? [anchorDate]
            : [];
    }

    if (frequency === "weekly") {
        let cursor = anchorDate;
        if (cursor < semStart) {
            const diffDays = Math.ceil(
                (Date.parse(`${semStart}T00:00:00Z`) -
                    Date.parse(`${cursor}T00:00:00Z`)) /
                    86400000
            );
            const steps = Math.max(0, Math.ceil(diffDays / 7));
            cursor = addDays(cursor, steps * 7);
        }

        const dates = [];
        let guard = 0;
        while (cursor <= semEnd && guard < 260) {
            if (cursor >= semStart) {
                dates.push(cursor);
            }
            cursor = addDays(cursor, 7);
            guard++;
        }

        return dates;
    }

    const dates = [];
    for (let step = 0; step < 120; step++) {
        const candidate = addMonthsClamped(anchorDate, step);
        if (candidate > semEnd) break;
        if (candidate >= semStart) {
            dates.push(candidate);
        }
    }

    return dates;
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
    timetable = timetableData,
    courses = courseCatalog,
    semesters = initialSemesters,
    options = {}
) {
    const { pruneInvalidUnstarted = false } = options;
    const courseList = courses?.length ? courses : courseCatalog;
    const semesterList = semesters?.length ? semesters : initialSemesters;

    const result = [...sessions];
    let changed = false;

    const validTemplates = new Map();

    timetable.forEach(slot => {
        const course = courseList.find(item => item.code === slot.code);
        if (!course) return;

        const semester = getCourseSemester(
            course,
            semesterList,
            clock?.dateKey
        );
        if (!semester) return;

        const dates = getSlotDatesInSemester(slot, semester);
        dates.forEach(date => {
            validTemplates.set(`${date}-${slot.id}`, { slot, date });
        });
    });

    validTemplates.forEach(({ slot, date }, templateKey) => {
        // Prevent a rescheduled class from being
        // generated again in its original slot.
        const existingTemplate = result.some(
            session => session.templateKey === templateKey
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
                location: existing.location || slot.location,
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

    if (pruneInvalidUnstarted && clock) {
        const filtered = result.filter(session => {
            if (
                !session.templateKey ||
                session.customRescheduled ||
                hasSessionStarted(session, clock)
            ) {
                return true;
            }

            return validTemplates.has(session.templateKey);
        });

        if (filtered.length !== result.length) {
            return filtered;
        }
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

export function getInitials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);

    if (parts.length === 0) {
        return "UA";
    }

    if (parts.length === 1) {
        return parts[0].slice(0, 2).toUpperCase();
    }

    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function getStudentStatus(
    session,
    matric = studentProfile.matric
) {
    return session?.records.find(
        student => student.matric === matric
    )?.status ?? "Not marked";
}

export function canTakeAttendance(
    session,
    clock,
    matric = studentProfile.matric
) {
    if (!isAttendanceOpen(session, clock)) {
        return false;
    }

    const student = session.records.find(
        item => item.matric === matric
    );

    const status = student?.status ?? "Not marked";

    return (
        status === "Not marked" ||
        status === "Absent"
    );
}

export function getAttendanceMessage(
    session,
    clock,
    matric = studentProfile.matric
) {
    if (!session) {
        return "Attendance session unavailable.";
    }

    const status = getStudentStatus(session, matric);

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

export function getStudentStats(
    sessions,
    clock,
    matric = studentProfile.matric
) {
    // Upcoming and ongoing classes do not affect
    // historical attendance statistics.
    const records = sessions
        .filter(
            session => isSessionEnded(session, clock)
        )
        .map(session => ({
            status: getStudentStatus(session, matric)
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

    const normalizedLocation = data.location.trim().toLowerCase();

    const overlapping = sessions.some(session => {
        if (
            session.id === editingId ||
            session.date !== data.date ||
            !(data.start < session.end && data.end > session.start)
        ) {
            return false;
        }

        const sameCourse = session.code === data.code;
        const sameVenue =
            Boolean(normalizedLocation) &&
            session.location?.trim().toLowerCase() === normalizedLocation;

        return sameCourse || sameVenue;
    });

    if (overlapping) {
        return "This class conflicts with another scheduled class in the same course or venue.";
    }

    return null;
}

export function validateTimetableSlot(
    slot,
    timetable,
    editingId = null,
    semesters = initialSemesters,
    courses = courseCatalog
) {
    const validTime = value =>
        /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

    const courseList = courses?.length ? courses : courseCatalog;
    const course =
        courseList.find(item => item.code === slot.code) ??
        getCourse(slot.code);

    const frequency = slot.frequency ?? "weekly";

    if (
        !course ||
        !SLOT_FREQUENCIES.includes(frequency) ||
        !slot.location?.trim()
    ) {
        return "Complete all class slot details.";
    }

    if (
        !slot.startDate ||
        !/^\d{4}-\d{2}-\d{2}$/.test(slot.startDate) ||
        !Number.isFinite(Date.parse(`${slot.startDate}T00:00:00Z`))
    ) {
        return "Select a valid first class date.";
    }

    const semester = getCourseSemester(
        course,
        semesters,
        slot.startDate
    );

    if (
        semester &&
        (slot.startDate < semester.startDate ||
            slot.startDate > semester.endDate)
    ) {
        return `First class date must be within ${semester.name} (${formatDate(
            semester.startDate
        )} – ${formatDate(semester.endDate)}).`;
    }

    if (!validTime(slot.start) || !validTime(slot.end)) {
        return "Enter valid start and end times.";
    }

    if (slot.start >= slot.end) {
        return "Slot end time must be after its start time.";
    }

    const candidateDates = semester
        ? getSlotDatesInSemester(slot, semester)
        : [slot.startDate];

    if (!candidateDates.length) {
        return "No class dates fall within the course's academic semester.";
    }

    const candidateDateSet = new Set(candidateDates);
    const normalizedLocation = slot.location.trim().toLowerCase();

    for (const item of timetable) {
        if (String(item.id) === String(editingId)) continue;
        if (!(slot.start < item.end && slot.end > item.start)) continue;

        const sameCourse = item.code === slot.code;
        const sameVenue =
            item.location?.trim().toLowerCase() === normalizedLocation;

        if (!sameCourse && !sameVenue) continue;

        const otherCourse =
            courseList.find(c => c.code === item.code) ??
            getCourse(item.code);
        const otherSemester = getCourseSemester(
            otherCourse,
            semesters,
            slot.startDate
        );
        const otherDates = otherSemester
            ? getSlotDatesInSemester(item, otherSemester)
            : [];

        const conflictingDate = otherDates.find(date =>
            candidateDateSet.has(date)
        );

        if (conflictingDate) {
            return `This slot conflicts with ${item.code} on ${formatDate(
                conflictingDate
            )} in the same course or venue.`;
        }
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

export function loadAccounts() {
    return loadArray(
        ACCOUNTS_KEY,
        initialAccounts
    );
}

export function loadCurrentUser(
    accounts = initialAccounts
) {
    try {
        const saved = JSON.parse(
            localStorage.getItem(CURRENT_USER_KEY)
        );

        if (!saved?.id) {
            return null;
        }

        return accounts.find(
            account =>
                account.id === saved.id &&
                account.status === "Active"
        ) ?? null;
    } catch {
        return null;
    }
}

export function loadTheme() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(THEME_KEY)
        );

        return saved === "light" ||
            saved === "dark" ||
            saved === "system"
            ? saved
            : "light";
    } catch {
        return "light";
    }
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


// ========================================
// ENROLLMENT CSV PARSER
// ========================================

function parseCSVLine(line) {
    const cells = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === "," && !inQuotes) {
            cells.push(current.trim());
            current = "";
        } else {
            current += char;
        }
    }

    cells.push(current.trim());
    return cells;
}

const HEADER_MATRIC_LABELS = new Set([
    "matric",
    "matricno",
    "matricnumber",
    "studentid",
    "studentmatric",
    "id",
    "idnumber"
]);

export function parseEnrollmentCSV(text) {
    const cleaned = String(text ?? "").replace(/^\uFEFF/, "");
    const lines = cleaned
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

    const byMatric = new Map();
    const skippedRows = [];

    lines.forEach((line, index) => {
        const cells = parseCSVLine(line);
        if (!cells.length) return;

        const firstNormalized = cells[0]
            .toLowerCase()
            .replace(/[\s_-]/g, "");

        if (index === 0 && HEADER_MATRIC_LABELS.has(firstNormalized)) {
            return;
        }

        const matric = cells[0].trim().toUpperCase();
        const courses = cells
            .slice(1)
            .flatMap(cell => cell.split(/[,;]/))
            .map(code => code.trim().toUpperCase())
            .filter(Boolean);

        if (!matric || !courses.length) {
            skippedRows.push(index + 1);
            return;
        }

        const existing = byMatric.get(matric) ?? [];
        const merged = [...new Set([...existing, ...courses])];
        byMatric.set(matric, merged);
    });

    const records = [...byMatric.entries()].map(([matric, courses]) => ({
        matric,
        courses
    }));

    const courseCodes = [
        ...new Set(records.flatMap(record => record.courses))
    ];

    return {
        records,
        courseCodes,
        skippedRows
    };
}

export function getAccountCourses(acc, enrollments = [], courses = []) {
    if (acc.role === "student") {
        const record = enrollments.find(
            item => item.matric === acc.idNumber?.toUpperCase()
        );
        if (record) {
            return record.courses ?? [];
        }
        return Array.isArray(acc.courses) ? acc.courses : [];
    }

    if (acc.role === "lecturer") {
        return [
            ...new Set([
                ...(Array.isArray(acc.courses) ? acc.courses : []),
                ...courses
                    .filter(
                        c =>
                            (c.lecturerId && c.lecturerId === acc.id) ||
                            (!c.lecturerId && c.lecturer === acc.name)
                    )
                    .map(c => c.code)
            ])
        ];
    }

    return [];
}