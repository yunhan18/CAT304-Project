// Campus time is fixed to Malaysia (UTC+8) regardless of the browser's timezone.
// Shifts a timestamp so its UTC fields read as Malaysia wall-clock time.
export const campusWallTime = (time = Date.now()) => time + 8 * 3600000;

// "YYYY-MM-DD" in Malaysia time.
export const campusDate = (time) =>
    new Date(campusWallTime(time)).toISOString().slice(0, 10);

// Monday (UTC midnight) of the week containing `date`, moved by `offset` weeks.
export function campusWeekStart(date = campusDate(), offset = 0) {
    const monday = new Date(date + "T00:00:00Z");
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7 + offset * 7);
    return monday;
}

// Week to display for a list of sessions: the current week if `today` is covered, otherwise
// the week of the nearest upcoming session, falling back to the most recent past one.
export function scheduledWeek(sessions, today = campusDate()) {
    const monday = campusWeekStart(today);
    const weekStart = monday.toISOString().slice(0, 10);
    let next;
    let previous;
    for (const { date } of sessions) {
        if (date >= weekStart && (!next || date < next)) next = date;
        if (date < weekStart && (!previous || date > previous)) previous = date;
    }
    const target = next || previous;
    return target ? campusWeekStart(target) : monday;
}

const campusDateLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
});
const campusTimeLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
});

export const formatCampusDate = (date) => campusDateLabel.format(date);
export const formatCampusTime = (date) => campusTimeLabel.format(date).toUpperCase();

// "13:05" -> "1:05 PM"
export function formatClassTime(time) {
    const [hour, minute] = time.split(":").map(Number);
    return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

// Human-readable session slot, e.g. "Mon, 5 Jan 2026 · 9:00 AM – 11:00 AM".
export const when = (s) =>
    `${formatCampusDate(new Date(`${s.date}T${s.start}+08:00`))} · ${formatClassTime(s.start)} – ${formatClassTime(s.end)}`;
