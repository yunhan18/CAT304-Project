// Shift to Malaysia wall time before formatting dates without the browser's timezone.
export const campusWallTime = (time = Date.now()) => time + 8 * 3600000;
export const campusDate = (time) =>
    new Date(campusWallTime(time)).toISOString().slice(0, 10);
export function campusWeekStart(date = campusDate(), offset = 0) {
    const monday = new Date(date + "T00:00:00Z");
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7 + offset * 7);
    return monday;
}
export function scheduledWeek(sessions, today = campusDate()) {
    const monday = campusWeekStart(today);
    const weekStart = monday.toISOString().slice(0, 10);
    let next;
    let previous;
    for (const { date } of sessions) {
        if (date >= weekStart && (!next || date < next)) next = date;
        if (date < weekStart && (!previous || date > previous)) previous = date;
    }
    return next || previous ? campusWeekStart(next || previous) : monday;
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

export function formatClassTime(time) {
    const [hour, minute] = time.split(":").map(Number);
    return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

export const when = (s) =>
    `${formatCampusDate(new Date(`${s.date}T${s.start}+08:00`))} · ${formatClassTime(s.start)} – ${formatClassTime(s.end)}`;
