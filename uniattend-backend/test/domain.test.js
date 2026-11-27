import assert from "node:assert/strict";
import test from "node:test";
import {
  active,
  applyAttendance,
  hashPassword,
  makeQr,
  publicSession,
  stamp,
  verifyGps,
  verifyQr,
} from "../src/Location Verification and Attendance Session Management/attendanceRules.js";

const session = {
  date: "2026-11-26",
  start: "10:00",
  end: "11:00",
  opens: "10:15",
  closes: "10:45",
  enabled: true,
  qr_secret: "private",
  password_hash: "private",
  records: [
    { student: "ST007", status: "Not marked" },
    { student: "ST001", status: "Present" },
  ],
};

test("attendance is open only within the enabled Malaysia-time window", () => {
  assert.equal(active(session, stamp(session.date, "10:14")), false);
  assert.equal(active(session, stamp(session.date, "10:15")), true);
  assert.equal(active(session, stamp(session.date, "10:45")), false);
  assert.equal(
    active({ ...session, enabled: false }, stamp(session.date, "10:30")),
    false,
  );
});

test("student session responses expose only their own record and omit secrets", () => {
  const visible = publicSession(
    session,
    { id: "ST007", role: "student" },
    stamp(session.date, "10:45"),
  );
  assert.equal(visible.ended, false);
  assert.equal(visible.attendanceClosed, true);
  assert.equal(
    publicSession(session, { id: "ST007", role: "student" }, stamp(session.date, "10:44"))
      .records[0].status,
    "Not marked",
  );
  assert.deepEqual(visible.records, [{ student: "ST007", status: "Absent" }]);
  assert.equal("qr_secret" in visible, false);
  assert.equal("password_hash" in visible, false);
});

test("QR tokens verify only for the active session and expire", () => {
  const now = stamp(session.date, "10:30");
  const openSession = {
    ...session,
    id: "session-1",
    qr: true,
    qr_secret: "test-secret",
  };
  const qr = makeQr(openSession, now);

  assert.doesNotThrow(() => verifyQr(openSession, qr.token, now));
  assert.throws(
    () => verifyQr(openSession, qr.token, qr.expires),
    /QR code expired/,
  );
  assert.throws(
    () => verifyQr(openSession, qr.token + "x", now),
    /Invalid QR code/,
  );
});

test("GPS verification rejects stale, inaccurate, and out-of-range readings", () => {
  const now = stamp(session.date, "10:30");
  const openSession = { ...session, lat: 3, lon: 101, radius: 100 };
  const location = {
    latitude: 3,
    longitude: 101,
    accuracy: 10,
    timestamp: now * 1000,
  };

  assert.equal(verifyGps(openSession, location, now), 0);
  assert.throws(
    () =>
      verifyGps(
        openSession,
        { ...location, timestamp: now * 1000 - 120000 },
        now,
      ),
    /stale or inaccurate/,
  );
  assert.throws(
    () => verifyGps(openSession, { ...location, accuracy: 101 }, now),
    /stale or inaccurate/,
  );
  assert.throws(
    () => verifyGps(openSession, { ...location, longitude: 101.01 }, now),
    /Outside attendance area/,
  );
});

test("check-in requires each enabled method and accepts disabled optional methods", () => {
  const now = stamp(session.date, "10:30");
  const student = { id: "ST007", role: "student" };
  const protectedSession = {
    ...session,
    id: "session-1",
    qr: true,
    gps: true,
    pw: true,
    lat: 3,
    lon: 101,
    radius: 100,
    qr_secret: "test-secret",
    password_hash: hashPassword("class-pass"),
  };
  const qr = makeQr(protectedSession, now).token;
  const location = {
    latitude: 3,
    longitude: 101,
    accuracy: 10,
    timestamp: now * 1000,
  };
  const validCheckIn = {
    password: "class-pass",
    token: qr,
    location,
  };
  const sessionForCheckIn = () => ({
    ...protectedSession,
    records: [{ ...session.records[0] }],
  });

  assert.throws(
    () =>
      applyAttendance(
        sessionForCheckIn(),
        student,
        "checkin",
        { ...validCheckIn, password: "wrong" },
        now,
      ),
    /Incorrect session password/,
  );
  assert.throws(
    () =>
      applyAttendance(
        sessionForCheckIn(),
        student,
        "checkin",
        { ...validCheckIn, token: "" },
        now,
      ),
    /Invalid QR code/,
  );
  assert.throws(
    () =>
      applyAttendance(
        sessionForCheckIn(),
        student,
        "checkin",
        {
          ...validCheckIn,
          location: { ...location, accuracy: 101 },
        },
        now,
      ),
    /stale or inaccurate/,
  );
  const checkedIn = applyAttendance(
    sessionForCheckIn(),
    student,
    "checkin",
    validCheckIn,
    now,
  );
  assert.equal(checkedIn.records[0].status, "Present");

  const noOptionalChecks = {
    ...protectedSession,
    qr: false,
    gps: false,
    pw: false,
    records: [{ ...session.records[0] }],
  };
  assert.equal(
    applyAttendance(noOptionalChecks, student, "checkin", {}, now).records[0]
      .status,
    "Present",
  );
});
