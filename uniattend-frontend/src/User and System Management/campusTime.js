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
export const when = (s) =>
  new Date(`${s.date}T${s.start}+08:00`).toLocaleDateString("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    weekday: "short",
    day: "numeric",
    month: "short",
  }) + ` · ${s.start}–${s.end}`;
