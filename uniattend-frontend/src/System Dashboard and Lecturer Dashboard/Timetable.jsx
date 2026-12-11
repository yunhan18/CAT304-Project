import { useEffect, useState } from "react";
import { ArrowRight, MapPin, X, CalendarDays, ChevronLeft, ChevronRight, Clock, List, LayoutGrid, Plus, UserRound } from "lucide-react";
import { Badge } from "../User and System Management/FormElements";
import { campusDate, campusWeekStart, scheduledWeek, formatClassTime, when } from "../User and System Management/campusTime";
import "./Timetable.css";

const accents = ["purple", "green", "orange", "blue"];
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

export default function Timetable({ courses, sessions, cancelledSessions = [], onSchedule, onAttendance, onEdit, onCancel }) {
    const [now, setNow] = useState(() => new Date());
    const [view, setView] = useState("week");
    const [selectedWeek, setSelectedWeek] = useState(null);
    const todayOnly = view === "today";
    const [selectedId, setSelectedId] = useState(null);
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 30000);
        return () => clearInterval(timer);
    }, []);

    // Treat calendar dates as UTC midnights after computing the campus date.
    const today = campusDate(now.getTime());
    const schedule = [...sessions, ...cancelledSessions];
    const monday = todayOnly ? campusWeekStart(today)
        : selectedWeek ? campusWeekStart(selectedWeek) : scheduledWeek(schedule, today);
    const dates = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(monday);
        date.setUTCDate(date.getUTCDate() + index);
        return { date, key: date.toISOString().slice(0, 10) };
    });
    const visible = dates.filter(({ key }, index) => todayOnly
        ? key === today
        : index < 5 || key === today || schedule.some((s) => s.date === key));
    const classes = schedule.filter((s) => visible.some(({ key }) => key === s.date));
    const details = classes.find((s) => s.id === selectedId);
    const canAdjust = details && !details.cancelledAt && now.getTime() <
        Date.parse(`${details.date}T${details.start}:00+08:00`);
    const startHour = Math.min(8, ...classes.map((s) => Math.floor(minutes(s.start) / 60)));
    const endHour = Math.max(19, ...classes.map((s) => Math.ceil(minutes(s.end) / 60)));
    const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index);
    const position = (time) => (minutes(time) / 60 - startHour) * 100 / hours.length;
    const time = campusClock.format(now);
    const timeLine = position(time);
    const codes = new Set(classes.map((s) => s.course));
    const courseByCode = new Map(courses.map((course, index) => [
        course.code, { ...course, accent: accents[index % accents.length] },
    ]));

    function changeView(value) {
        setView(value);
        setSelectedId(null);
    }
    function changeWeek(offset) {
        if (todayOnly) setView("week");
        setSelectedWeek(campusWeekStart(dates[0].key, offset).toISOString().slice(0, 10));
        setSelectedId(null);
    }
    const range = todayOnly ? dateLabel.format(visible[0].date) + `, ${visible[0].date.getUTCFullYear()}` : `${dateLabel.format(dates[0].date)} – ${dateLabel.format(dates[6].date)}, ${dates[6].date.getUTCFullYear()}`;

    // Allocate side-by-side lanes for overlapping sessions within each day.
    function eventLanes(key) {
        const events = classes.filter((s) => s.date === key).sort((a, b) => minutes(a.start) - minutes(b.start));
        const groups = [];
        let group;
        for (const event of events) {
            const start = minutes(event.start), end = minutes(event.end);
            if (!group || start >= group.end) {
                group = { events: [], lanes: [], end };
                groups.push(group);
            }
            let lane = group.lanes.findIndex((until) => until <= start);
            if (lane === -1) lane = group.lanes.length;
            group.lanes[lane] = end;
            group.end = Math.max(group.end, end);
            group.events.push({ event, lane });
        }
        return groups.flatMap((g) => g.events.map((item) => ({ ...item, count: g.lanes.length })));
    }

    return (
        <div className="timetable">
            <div className="tt-intro">
                <div><h2><CalendarDays size={21} /> Class schedule</h2><p>View your classes, lecturers and venues.</p></div>
                {onSchedule && <button type="button" onClick={onSchedule}><Plus size={17} /> Schedule class</button>}
            </div>
            <div className="timetable-toolbar">
                <div className="tt-week-nav">
                    <button type="button" className="secondary tt-arrow" aria-label="Previous week" onClick={() => changeWeek(-1)}><ChevronLeft size={18} /></button>
                    <div className="tt-date-range"><strong>{range}</strong><small>Malaysia time · GMT+8</small></div>
                    <button type="button" className="secondary tt-arrow" aria-label="Next week" onClick={() => changeWeek(1)}><ChevronRight size={18} /></button>
                    <button type="button" className="secondary tt-this-week" onClick={() => { changeView("week"); setSelectedWeek(today); }}>This week</button>
                </div>
                <div className="timetable-views" role="group" aria-label="Timetable view">
                    <button type="button" aria-pressed={view === "week"} onClick={() => changeView("week")}><LayoutGrid size={15} /> Week</button>
                    <button type="button" aria-pressed={view === "today"} onClick={() => changeView("today")}>Today</button>
                    <button type="button" aria-pressed={view === "agenda"} onClick={() => changeView("agenda")}><List size={15} /> Agenda</button>
                </div>
            </div>
            {details && (
                <section className="panel tt-details" aria-label="Selected class details">
                    <div className="section-heading">
                        <div>
                            <Badge>{details.course}</Badge>
                            <h2>{courseByCode.get(details.course)?.name || details.course}</h2>
                        </div>
                        <button className="secondary" aria-label="Close class details" onClick={() => setSelectedId(null)}>
                            <X size={18} />
                        </button>
                    </div>
                    <p>{when(details)} · {details.room} · {courseByCode.get(details.course)?.lecturer}</p>
                    {details.cancelledAt ? <Badge>Cancelled</Badge> : <>
                        <p>Attendance {formatClassTime(details.opens)} – {formatClassTime(details.closes)} · {details.active ? "Open" : details.ended ? "Ended" : "Closed"}</p>
                        <div className="tt-class-actions">
                            <button className="secondary" onClick={() => onAttendance?.(details.id)}>
                                View attendance <ArrowRight size={17} />
                            </button>
                            {canAdjust && onEdit && <button className="secondary" onClick={() => onEdit(details)}>Edit this class</button>}
                            {canAdjust && onCancel && <button className="secondary" onClick={() => onCancel(details)}>Cancel this class</button>}
                        </div>
                    </>}
                </section>
            )}
            {!classes.length && <div className="timetable-empty"><CalendarDays size={24} /><strong>{todayOnly ? "No classes scheduled today" : "No classes scheduled this week"}</strong><span>Your scheduled classes will appear here.</span></div>}
            {view === "agenda" ? <section className="tt-agenda" aria-label="Weekly agenda">
                    {visible.map(({ key, date }) => {
                        const items = classes.filter((s) => s.date === key).sort((a, b) => a.start.localeCompare(b.start));
                        if (!items.length) return null;
                        return <div className="tt-agenda-day" key={key}>
                            <h3>{weekday.format(date)} <span>{dateLabel.format(date)}{key === today ? " · Today" : ""}</span></h3>
                            {items.map((s) => {
                                const c = courseByCode.get(s.course);
                                return <button type="button" className="tt-agenda-event" key={s.id} aria-pressed={selectedId === s.id} onClick={() => setSelectedId(s.id)}>
                                    <span className="tt-agenda-time">{formatClassTime(s.start)}<small>{formatClassTime(s.end)}</small></span>
                                    <i className={`course-dot ${c?.accent || "purple"}`} />
                                    <span className="tt-agenda-info"><small>{s.course}{s.cancelledAt ? " · Cancelled" : ""}</small><strong>{c?.name || s.course}</strong><span><MapPin size={13} /> {s.room || "Venue pending"}</span>{c?.lecturer && <span><UserRound size={13} /> {c.lecturer}</span>}</span>
                                    <ChevronRight size={17} />
                                </button>;
                            })}
                        </div>;
                    })}
                </section> :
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
                  {hourLabel(hour)}{hour === 18 && <> –<br />{hourLabel(hour + 1)}</>}
                </span>
                                ))}
                            </div>
                            {visible.map(({ key }) => (
                                <div key={key} className={"calendar-day" + (key === today ? " today" : "")}>
                                    {eventLanes(key).map(({ event: s, lane, count }) => {
                                        const course = courseByCode.get(s.course);
                                        return (
                                            <button key={s.id} className={`calendar-event ${course?.accent || "purple"}`}
                                                    style={{ top: position(s.start) + "%", height: position(s.end) - position(s.start) + "%", left: `calc(${lane * 100 / count}% + 4px)`, width: `calc(${100 / count}% - 8px)` }}
                                                    title={`${course?.name || s.course} · ${s.room} · ${formatClassTime(s.start)} – ${formatClassTime(s.end)}`}
                                                    aria-label={`${s.course}, ${course?.name || s.course}, ${formatClassTime(s.start)} to ${formatClassTime(s.end)}, ${s.room}`}
                                                    aria-pressed={selectedId === s.id}
                                                    onClick={() => setSelectedId(s.id)}>
                                                <small>{s.course}{s.cancelledAt ? " · Cancelled" : ""}</small>
                                                <strong>{course?.name || s.course}</strong>
                                                <span><Clock size={12} /> {formatClassTime(s.start)} – {formatClassTime(s.end)}</span>
                                                <span><MapPin size={12} /> {s.room || "Venue pending"}</span>
                                                {course?.lecturer && <span><UserRound size={12} /> {course.lecturer}</span>}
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
                </section>}
            <div className="calendar-legend">
                {[...codes].map((code) => (
                    <span key={code}><i className={`course-dot ${courseByCode.get(code)?.accent || "purple"}`} />
                        {code} · {courseByCode.get(code)?.name || code}
          </span>
                ))}
            </div>
        </div>
    );
}
