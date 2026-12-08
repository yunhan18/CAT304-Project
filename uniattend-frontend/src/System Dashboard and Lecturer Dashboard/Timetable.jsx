import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, MapPin, X } from "lucide-react";
import { Badge } from "../User and System Management/FormElements";
import { campusDate, campusWeekStart, scheduledWeek, when } from "../User and System Management/campusTime";
import "./Timetable.css";

const accents = ["purple", "green", "orange", "blue"];
const courseAccents = { CPC353: "purple", CPC354: "green", CPC355: "orange", CPC356: "blue" };
const dateLabel = new Intl.DateTimeFormat("en-MY", {
  day: "numeric", month: "short", timeZone: "UTC",
});
const weekday = new Intl.DateTimeFormat("en-MY", {
  weekday: "long", timeZone: "UTC",
});
const campusClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const minutes = (time) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};
const hourLabel = (hour) => `${hour % 12 || 12} ${hour % 24 < 12 ? "AM" : "PM"}`;

export default function Timetable({ courses, sessions, onSchedule, onAttendance }) {
  const [now, setNow] = useState(() => new Date());
  const [todayOnly, setTodayOnly] = useState(false);
  const [selectedWeek, setSelectedWeek] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Treat calendar dates as UTC midnights after computing the campus date.
  const today = campusDate(now.getTime());
  const monday = todayOnly ? campusWeekStart(today)
    : selectedWeek ? campusWeekStart(selectedWeek) : scheduledWeek(sessions, today);
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setUTCDate(date.getUTCDate() + index);
    return { date, key: date.toISOString().slice(0, 10) };
  });
  const visible = dates.filter(({ key }, index) => todayOnly
    ? key === today
    : index < 5 || key === today || sessions.some((s) => s.date === key));
  const classes = sessions.filter((s) => visible.some(({ key }) => key === s.date));
  const details = classes.find((s) => s.id === selectedId);
  const startHour = Math.min(8, ...classes.map((s) => Math.floor(minutes(s.start) / 60)));
  const endHour = Math.max(19, ...classes.map((s) => Math.ceil(minutes(s.end) / 60)));
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index);
  const position = (time) => (minutes(time) / 60 - startHour) * 100 / hours.length;
  const time = campusClock.format(now);
  const timeLine = position(time);
  const codes = new Set(classes.map((s) => s.course));
  const courseByCode = new Map(courses.map((course, index) => [
    course.code, { ...course, accent: courseAccents[course.code] || accents[index % accents.length] },
  ]));

  function changeView(showToday) {
    setTodayOnly(showToday);
    setSelectedId(null);
  }

  function changeWeek(offset) {
    setSelectedWeek(campusWeekStart(dates[0].key, offset).toISOString().slice(0, 10));
    setSelectedId(null);
  }

  return (
    <div className="timetable">
      <div className="timetable-toolbar">
        <div className="timetable-views" role="group" aria-label="Timetable view">
          <button type="button" aria-pressed={!todayOnly} onClick={() => changeView(false)}>
            All courses
          </button>
          <button type="button" aria-pressed={todayOnly} onClick={() => changeView(true)}>
            Today
          </button>
        </div>
        {!todayOnly && (
          <div className="timetable-views" role="group" aria-label="Timetable week">
            <button type="button" aria-label="Previous week" onClick={() => changeWeek(-1)}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Next week" onClick={() => changeWeek(1)}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
        <span>
          {todayOnly
            ? dateLabel.format(visible[0].date)
            : `${dateLabel.format(dates[0].date)} – ${dateLabel.format(dates[6].date)}`}
          {" · GMT+8"}
        </span>
        {onSchedule && <button onClick={onSchedule}>+ Schedule class</button>}
      </div>
      {details && (
        <section className="panel">
          <div className="section-heading">
            <div>
              <Badge>{details.course}</Badge>
              <h2>{courseByCode.get(details.course)?.name}</h2>
            </div>
            <button className="secondary" aria-label="Close class details" onClick={() => setSelectedId(null)}>
              <X size={18} />
            </button>
          </div>
          <p>{when(details)} · {details.room} · {courseByCode.get(details.course)?.lecturer}</p>
          <p>Attendance {details.opens}–{details.closes} · {details.active ? "Open" : details.ended ? "Ended" : "Closed"}</p>
          <button className="secondary" onClick={() => onAttendance(details.id)}>
            View attendance <ArrowRight size={17} />
          </button>
        </section>
      )}
      {!classes.length && (
        <p className="timetable-empty">{todayOnly ? "No classes scheduled today." : "No classes scheduled this week."}</p>
      )}
      <section className="calendar-container" aria-label={todayOnly ? "Today's timetable" : "Weekly timetable"}>
        <div className="calendar-scroll">
          <div className={todayOnly ? "calendar-grid single-day" : "calendar-grid"}
            style={{ "--days": visible.length, "--hours": hours.length }}>
            <div className="calendar-corner">GMT+8</div>
            {visible.map(({ date, key }) => (
              <div key={key} className={"calendar-day-heading" + (key === today ? " today" : "")}>
                <strong>{weekday.format(date)}</strong>
                <span>{dateLabel.format(date)}</span>
              </div>
            ))}
            <div className="calendar-hours">
              {hours.map((hour, index) => (
                <span key={hour} style={{ top: index * 100 / hours.length + "%" }}>
                  {hourLabel(hour)} – {hourLabel(hour + 1)}
                </span>
              ))}
            </div>
            {visible.map(({ key }) => (
              <div key={key} className={"calendar-day" + (key === today ? " today" : "")}>
                {classes.filter((s) => s.date === key).map((s) => {
                  const course = courseByCode.get(s.course);
                  return (
                    <button key={s.id} className={`calendar-event ${course?.accent || "purple"}`}
                      style={{ top: position(s.start) + "%", height: position(s.end) - position(s.start) + "%" }}
                      title={`${course?.name || s.course} · ${s.room} · ${s.start}–${s.end}`}
                      aria-label={`${s.course}, ${course?.name || s.course}, ${s.start} to ${s.end}, ${s.room}`}
                      aria-pressed={selectedId === s.id}
                      onClick={() => setSelectedId(s.id)}>
                      <small>{s.course}</small>
                      <strong>{course?.name || s.course}</strong>
                      <span><MapPin size={12} /> {s.room} · {s.start}–{s.end}</span>
                    </button>
                  );
                })}
                {key === today && timeLine >= 0 && timeLine < 100 && (
                  <div className="current-time-line" style={{ top: timeLine + "%" }} />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
      <div className="calendar-legend">
        {[...codes].map((code) => (
          <span key={code}><i className={`course-dot ${courseByCode.get(code)?.accent || "purple"}`} />
            {code} · {courseByCode.get(code)?.name}
          </span>
        ))}
      </div>
    </div>
  );
}
