import { useEffect } from "react";

export function useAttendanceDeadline(data, refresh) {
  useEffect(() => {
    if (!data) return;
    const nextClose = data.sessions.reduce((nearest, session) => {
      const closes = Date.parse(`${session.date}T${session.closes}:00+08:00`) / 1000;
      return !session.attendanceClosed && closes > data.serverTime
        ? Math.min(nearest, closes)
        : nearest;
    }, Infinity);
    const delay = Math.ceil((nextClose - data.serverTime) * 1000);
    // The regular poll will reschedule deadlines farther away.
    if (delay > 15000 || !Number.isFinite(delay)) return;
    const timer = setTimeout(() => refresh().catch(() => {}), delay);
    return () => clearTimeout(timer);
  }, [data]);
}
