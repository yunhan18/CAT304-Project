import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
  createHmac,
} from "node:crypto";
export class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function requireValue(value, message, status = 400) {
  if (!value) throw new ApiError(message, status);
}
export const seconds = () => Date.now() / 1000;
export const id = () => randomUUID();
export function validId(value) {
  requireValue(
    typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value),
    "Invalid identifier",
  );
  return value;
}
export function text(value, min, max, label) {
  requireValue(typeof value === "string", `Invalid ${label}`);
  const v = value.trim();
  requireValue(
    v.length >= min && v.length <= max,
    `${label} must contain ${min}–${max} characters`,
  );
  return v;
}
export function stamp(date, time) {
  return Date.parse(`${date}T${time}:00+08:00`) / 1000;
}
function calendarDay(date) {
  requireValue(typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date), "Invalid date");
  const day = new Date(`${date}T00:00:00Z`);
  requireValue(Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === date, "Invalid calendar date");
  return day;
}

export function weeklyDates(start, repeat) {
  if (repeat === undefined) return [start];
  requireValue(repeat && Array.isArray(repeat.weekdays) && repeat.weekdays.length > 0 &&
    repeat.weekdays.length <= 7 && repeat.weekdays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6),
    "Choose at least one valid weekday");
  const first = calendarDay(start);
  const last = calendarDay(repeat.until);
  requireValue(last >= first && last - first <= 182 * 86400000,
    "Choose an end date within 26 weeks of the start date");
  const dates = [];
  for (const day = first; day <= last; day.setUTCDate(day.getUTCDate() + 1)) {
    if (repeat.weekdays.includes(day.getUTCDay())) dates.push(day.toISOString().slice(0, 10));
  }
  requireValue(dates.length > 0, "No selected weekdays fall within those dates");
  return dates;
}
export function active(s, now = seconds()) {
  return Boolean(
    s.enabled &&
    stamp(s.date, s.opens) <= now &&
    now < stamp(s.date, s.closes),
  );
}
export function authorize(u, c) {
  requireValue(c, "Course not found", 404);
  requireValue(
    u.role === "lecturer"
      ? [c.lecturer_id, c.lecturer_second_half_id].filter(Boolean).includes(u.id)
      : u.role === "student" && (c.students ?? []).some((r) => r.student === u.id),
    "Access denied",
    403,
  );
}
export function lecturerForDate(course, date, semester) {
  const firstHalfLecturer = course.lecturer_id || "";
  const secondHalfLecturer = course.lecturer_second_half_id || firstHalfLecturer;
  if (firstHalfLecturer === secondHalfLecturer) return firstHalfLecturer;
  requireValue(semester?.startDate && semester?.endDate,
    "Assign a semester before assigning a separate Second Half lecturer.");
  const midpoint = new Date((Date.parse(`${semester.startDate}T00:00:00Z`) +
    Date.parse(`${semester.endDate}T00:00:00Z`)) / 2).toISOString().slice(0, 10);
  return date <= midpoint ? firstHalfLecturer : secondHalfLecturer;
}
export function role(u, expected) {
  requireValue(u.role === expected, `${expected} access required`, 403);
}
export function hashPassword(value) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(value, salt, 64).toString("hex");
}
export function verifyPassword(value, stored) {
  if (typeof value !== "string" || value.length > 128 || !stored) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const actual = scryptSync(value, salt, 64),
    expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function rotateSecret() {
  return randomBytes(32).toString("hex");
}
export function makeQr(s, now = seconds()) {
  requireValue(
    s.qr && active(s, now),
    "QR available only while attendance is open",
    409,
  );
  const opens = stamp(s.date, s.opens);
  const closes = stamp(s.date, s.closes);
  const interval = s.qrMode === "15" ? 15 : 30;
  const expires = s.qrMode === "fixed"
    ? closes
    : Math.min(opens + (Math.floor((now - opens) / interval) + 1) * interval, closes);
  const payload = `${s.id}.${expires}`;
  return {
    token:
      payload +
      "." +
      createHmac("sha256", s.qr_secret).update(payload).digest("hex"),
    expires,
    refreshAfterMs: s.qrMode === "fixed" ? null : Math.ceil((expires - now) * 1000),
  };
}
export function verifyQr(s, token, now = seconds()) {
  const bits = typeof token === "string" ? token.split(".") : [];
  requireValue(
    bits.length === 3 && bits[0] === s.id && /^\d+$/.test(bits[1]),
    "Invalid QR code",
  );
  requireValue(
    now < Number(bits[1]) && Number(bits[1]) <= stamp(s.date, s.closes),
    "QR code expired; scan again",
  );
  const expected = createHmac("sha256", s.qr_secret)
    .update(bits.slice(0, 2).join("."))
    .digest("hex");
  requireValue(
    /^[a-f0-9]{64}$/.test(bits[2]) &&
      timingSafeEqual(Buffer.from(bits[2]), Buffer.from(expected)),
    "Invalid QR code",
  );
}
// Keep the default session's GPS accuracy tolerance for smaller classrooms.
const GPS_ACCURACY_FLOOR_METRES = 100;
export function verifyGps(s, g, now = seconds()) {
  requireValue(
    g &&
      ["latitude", "longitude", "accuracy", "timestamp"].every(
        (k) => typeof g[k] === "number" && Number.isFinite(g[k]),
      ),
    "GPS reading is missing or invalid",
  );
  requireValue(
    Math.abs(g.latitude) <= 90 &&
      Math.abs(g.longitude) <= 180 &&
      g.accuracy >= 0 &&
      Math.abs(now - g.timestamp / 1000) <= 60,
    "GPS reading is stale or invalid. Try again.",
  );
  const maxAccuracy = Math.max(GPS_ACCURACY_FLOOR_METRES, s.radius);
  requireValue(
    g.accuracy <= maxAccuracy,
    `GPS uncertainty is ${Math.ceil(g.accuracy)} m. Enable precise location and retry (maximum ${maxAccuracy} m).`,
  );
  const rad = (x) => (x * Math.PI) / 180;
  const a =
    Math.sin(rad(g.latitude - s.lat) / 2) ** 2 +
    Math.cos(rad(g.latitude)) *
      Math.cos(rad(s.lat)) *
      Math.sin(rad(g.longitude - s.lon) / 2) ** 2;
  const distance = 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  requireValue(
    // Allow one micrometre for floating-point error at the boundary.
    distance <= s.radius + 1e-6,
    `Outside attendance area (${Math.ceil(distance)} m away, allowed radius ${s.radius} m)`,
  );
  return distance;
}
export function publicSession(s, u, now = seconds()) {
  const { qr_secret, password_hash, display_password, attendance_due, attendance_closed_at, attendance_opened, ...safe } = s;
  safe.active = active(s, now);
  safe.ended = now >= stamp(s.date, s.end);
  safe.attendanceClosed = attendance_closed_at != null || now >= stamp(s.date, s.closes);
  safe.attendanceOpened = attendance_opened === true || attendance_closed_at != null ||
    (!!s.enabled && now >= stamp(s.date, s.opens));
  safe.records = (s.records ?? [])
    .filter((r) => u.role === "lecturer" || r.student === u.id)
    .map((r) => ({
      ...r,
      status: r.status === "Not marked" && safe.attendanceClosed ? "Absent" : r.status,
    }));
  return safe;
}

export function markUnrecordedAbsent(records, updated) {
  return records.map((record) =>
    record.status === "Not marked" ? { ...record, status: "Absent", updated } : record,
  );
}

export function setAttendanceEnabled(session, enabled, now = seconds()) {
  if (session.enabled === enabled) return;
  const deadline = stamp(session.date, session.closes);
  if (enabled) {
    const closedAt = session.attendance_closed_at;
    if (closedAt != null && now < deadline) {
      session.records = session.records.map((record) =>
        record.status === "Absent" && record.updated === closedAt
          ? { ...record, status: "Not marked", updated: null }
          : record,
      );
    }
    delete session.attendance_closed_at;
    session.attendance_due = deadline;
  } else if (now >= stamp(session.date, session.opens)) {
    session.attendance_opened = true;
    if (now < deadline) {
      session.attendance_closed_at = now;
      session.records = markUnrecordedAbsent(session.records, now);
      delete session.attendance_due;
    }
  }
  session.enabled = enabled;
}

export function validateSession(data, old, c, otherSessions, now = seconds()) {
  const course = validId(data.course);
  requireValue(course === c.code, "Invalid course");
  if (old) {
    requireValue(
      old.course === course,
      "Course cannot change on an existing session",
    );
  }
  const { date, start, end, opens, closes } = data;
  calendarDay(date);
  requireValue(
    [start, end, opens, closes].every(
      (x) => typeof x === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(x),
    ),
    "Invalid time",
  );
  requireValue(start < end, "Class end time must be after the class start time.");
  if (old && (date !== old.date || start !== old.start)) {
    requireValue(stamp(date, start) > now, "Choose a new class start time in the future.");
  }
  requireValue(old || stamp(date, end) > now, "Choose a class end time that has not passed.");
  requireValue(
    opens < closes,
    "Attendance must close after it opens.",
  );
  // Validate facial verification configuration
  const face = data.face === undefined
    ? (old?.face ?? false)
    : data.face;

  requireValue(
    typeof face === "boolean",
    "Invalid facial verification setting"
  );

  requireValue(
    !face ||
        process.env.FACE_ATTENDANCE_ENABLED === "true",
    "Facial attendance verification is not enabled.",
    403
  );
  for (const k of ["enabled", "qr", "gps", "pw"])
    requireValue([true, false, 0, 1].includes(data[k]), `Invalid ${k} setting`);
  const noRestriction = data.noRestriction ?? false;
  requireValue(typeof noRestriction === "boolean", "Invalid no restriction setting");
  requireValue(!noRestriction || !(data.qr || data.gps || data.pw || face), "No restriction cannot be combined with verification checks");
  const qrMode = data.qrMode ?? old?.qrMode ?? "30";
  requireValue(["fixed", "15", "30"].includes(qrMode), "Invalid QR code refresh setting");
  if (old && now >= stamp(old.date, old.start))
    requireValue(
      ["course", "date", "start", "room"].every(
        (k) => data[k] === old[k],
      ),
      "Course, date, start time and venue are locked after class starts",
    );
  const students = new Set(c.students.map((r) => r.student));
  requireValue(
    !otherSessions.some(
      (s) =>
        s.id !== old?.id &&
        !s.cancelledAt &&
        s.date === date &&
        start < s.end &&
        end > s.start &&
        (s.lecturer_id === c.lecturer_id ||
          s.records.some((r) => students.has(r.student))),
    ),
    "Class overlaps another class for this lecturer or roster",
  );
  let lat = null,
    lon = null,
    radius = 100;
  if (data.gps) {
    requireValue(
      [data.lat, data.lon, data.radius].every(
        (v) => v !== "" && v !== null && v !== undefined,
      ),
      "Enter classroom coordinates and radius",
    );
    [lat, lon, radius] = [data.lat, data.lon, data.radius].map(Number);
    requireValue(
      [lat, lon, radius].every(Number.isFinite) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lon) <= 180 &&
        radius >= 10 &&
        radius <= 5000,
      "Invalid GPS centre or radius (10–5000m)",
    );
  }
  let password_hash = old?.password_hash || null;
  if (data.password) {
    requireValue(
      typeof data.password === "string" &&
        data.password.length >= 4 &&
        data.password.length <= 128,
      "Session password must be 4–128 characters",
    );
    password_hash = hashPassword(data.password);
  }
  requireValue(!data.pw || password_hash, "Enter a session password");
  const previousDeadline = old ? stamp(old.date, old.closes) : null;
  let records = old?.records;
  if (old && data.enabled && old.attendance_closed_at == null &&
    previousDeadline <= now && stamp(date, closes) > now) {
    records = records.map((record) =>
      record.status === "Absent" && record.updated === previousDeadline
        ? { ...record, status: "Not marked", updated: null }
        : record,
    );
  }
  const session = {
    id: old?.id || id(),
    ...(old?.seriesId ? { seriesId: old.seriesId } : {}),
    course,
    lecturer_id: c.lecturer_id,
    date,
    start,
    end,
    opens,
    closes,
    ...(old?.attendance_closed_at != null
      ? { attendance_closed_at: old.attendance_closed_at }
      : { attendance_due: stamp(date, closes) }),
    ...(old?.attendance_opened ? { attendance_opened: true } : {}),
    room: text(data.room, 1, 150, "Room"),
    enabled: old ? !!old.enabled : !!data.enabled,
    noRestriction,
    qr: !!data.qr,
    qrMode,
    gps: !!data.gps,
    pw: !!data.pw,
    face,
    lat,
    lon,
    radius,
    password_hash,
    ...(data.pw && !data.password && old?.display_password ? { display_password: old.display_password } : {}),
    qr_secret: rotateSecret(),
    records:
      records ||
      c.students.map((r) => ({
        ...r,
        status: "Not marked",
        reason: "",
        review_note: "",
        updated: null,
      })),
  };
  setAttendanceEnabled(session, !!data.enabled, now);
  return session;
}
// Validate attendance requirements without recording attendance
export function validateCheckInRequirements(
    s,
    u,
    data,
    now = seconds()
) {

    role(u, "student");

    const record = s.records.find(
        r => r.student === u.id
    );

    requireValue(
        record,
        "Student not on session roster",
        403
    );

    requireValue(
        ["Not marked", "Absent"].includes(record.status),
        "Attendance already recorded or pending",
        409
    );

    requireValue(
        active(s, now),
        "Attendance is closed or outside class time",
        409
    );

    if (s.pw) {

        requireValue(
            verifyPassword(data.password, s.password_hash),
            "Incorrect session password"
        );
    }

    if (s.qr) {

        verifyQr(s, data.token, now);
    }

    if (s.gps) {

        verifyGps(s, data.location, now);
    }

    return record;
}
export function applyAttendance(s, u, path, data, now = seconds()) {
  const isRecord = path === "record";
  role(u, isRecord ? "lecturer" : "student");
  const student = isRecord ? validId(data.student) : u.id;
  const r = s.records.find((r) => r.student === student);
  requireValue(r, "Student not on session roster", 403);
  if (isRecord) {
    requireValue(now >= stamp(s.date, s.start), "Class has not started");
    requireValue(
      ["Present", "Absent", "Excused"].includes(data.status),
      "Invalid status",
    );
    r.status = data.status;
    r.review_note = text(data.note ?? "", 0, 1000, "Review/correction reason");
  } else {
    requireValue(
      ["Not marked", "Absent"].includes(r.status),
      "Attendance already recorded or pending",
      409,
    );
    if (path === "review") {
      requireValue(
        stamp(s.date, s.start) <= now &&
          now <= stamp(s.date, s.end) + 7 * 86400,
        "Review requests allowed from class start until seven days after class",
      );
      r.reason = text(data.reason, 5, 1000, "Reason");
      r.status = "Pending Review";
    } else {

      // Prevent ordinary check-in for face-required sessions
      requireValue(
        !s.face,
        "This attendance session requires facial verification.",
        409
      );

      validateCheckInRequirements(s, u, data, now);

      r.status = "Present";
      r.reason = "";
    }
    r.review_note = "";
  }
  r.updated = now;
  return s;
}
