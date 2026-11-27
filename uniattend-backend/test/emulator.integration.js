import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const { FIREBASE_AUTH_EMULATOR_HOST, FIRESTORE_EMULATOR_HOST, FIREBASE_PROJECT_ID } = process.env;
const loopbackHost = /^(127\.0\.0\.1|localhost):\d+$/;
assert.match(FIREBASE_PROJECT_ID ?? "", /^demo-/);
assert.match(FIREBASE_AUTH_EMULATOR_HOST ?? "", loopbackHost);
assert.match(FIRESTORE_EMULATOR_HOST ?? "", loopbackHost);

const { app } = await import("../src/api.js");
const { col } = await import("../src/User and System Management/firebase.js");
const { hashPassword, rotateSecret, verifyPassword } = await import("../src/Location Verification and Attendance Session Management/attendanceRules.js");
const { finalizeSession } = await import("../src/Location Verification and Attendance Session Management/finalizeAttendance.js");

test("dashboards and attendance read and write Firestore", { timeout: 90000 }, async () => {
  execFileSync(process.execPath, [
    fileURLToPath(new URL("../scripts/seed.js", import.meta.url)),
  ], { stdio: "inherit", timeout: 60000 });

  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api";
    const health = await fetch(url + "/health");
    assert.equal((await health.json()).ok, true);
    const unauthenticated = await fetch(url + "/state");
    assert.equal(unauthenticated.status, 401);
    await unauthenticated.text();

    const accounts = {};
    for (const [email, password, role, courseCount] of [
      ["lecturer1@uniattend.test", "Lecturer123!", "lecturer", 1],
      ["st007@uniattend.test", "Student123!", "student", 4],
    ]) {
      const signIn = await fetch(
        "http://" + FIREBASE_AUTH_EMULATOR_HOST +
          "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
        },
      );
      const credentials = await signIn.json();
      assert.equal(signIn.status, 200, JSON.stringify(credentials.error));
      const response = await fetch(url + "/state", {
        headers: { Authorization: "Bearer " + credentials.idToken },
      });
      const state = await response.json();
      assert.equal(response.status, 200, state.error);
      assert.equal(state.user.role, role);
      assert.equal(state.courses.length, courseCount);
      assert.ok(state.sessions.length > 0);
      accounts[role] = { token: credentials.idToken, state };
      if (role === "student") {
        assert.ok(state.courses.every((course) => course.students.length === 0));
        assert.ok(state.sessions.every((session) =>
          session.records.every((record) => record.student === state.user.id)
        ));
      }
    }

    async function request(role, path, data, expected = 200) {
      const response = await fetch(url + "/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + accounts[role].token,
          "Content-Type": "application/json",
          "X-UniAttend": "1",
          Origin: "http://localhost:5174",
        },
        body: data && JSON.stringify(data),
      });
      const body = await response.text();
      assert.equal(response.status, expected, body);
      return path.startsWith("export") ? body : JSON.parse(body);
    }

    const student = accounts.student.state.user;
    const course = accounts.lecturer.state.courses[0].code;
    const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const fixtures = [col("sessions").doc(randomUUID()), col("sessions").doc(randomUUID())];
    const [passwordRef, qrRef] = fixtures;
    const title = "Integration reminder " + randomUUID();
    try {
      const schedule = {
        course, date: new Date(Date.now() + 31 * 86400000).toISOString().slice(0, 10),
        start: "14:00", end: "15:00", opens: "14:00", closes: "14:30",
        room: "Generated password test", enabled: true, qr: false, gps: false, pw: true,
      };
      const created = await request("lecturer", "session", schedule);
      const generatedRef = col("sessions").doc(created.id);
      fixtures.push(generatedRef);
      assert.match(created.password, /^[A-Z2-9]{6}$/);
      const storedSession = (await generatedRef.get()).data();
      assert.equal(storedSession.enabled, true);
      const scheduled = (await request("student", "state")).sessions.find((s) => s.id === created.id);
      assert.equal(scheduled.active, false);
      assert.equal(scheduled.records[0].status, "Not marked");
      assert.equal(storedSession.password, undefined);
      assert.ok(verifyPassword(created.password, storedSession.password_hash));
      const unchanged = await request("lecturer", "session", { ...schedule, id: created.id });
      assert.equal(unchanged.password, undefined);
      assert.equal((await generatedRef.get()).data().password_hash, storedSession.password_hash);
      const rotated = await request("lecturer", "session", { ...schedule, id: created.id, regeneratePassword: true });
      assert.match(rotated.password, /^[A-Z2-9]{6}$/);
      assert.ok(verifyPassword(rotated.password, (await generatedRef.get()).data().password_hash));
      const closingTime = storedSession.attendance_due;
      await generatedRef.update({
        records: storedSession.records.map((record) =>
          record.student === student.id ? record : { ...record, status: "Present" },
        ),
      });
      await finalizeSession(await generatedRef.get(), closingTime - 1);
      assert.equal((await generatedRef.get()).data().records.find((r) => r.student === student.id).status, "Not marked");
      await finalizeSession(await generatedRef.get(), closingTime);
      const finalized = (await generatedRef.get()).data();
      assert.equal(finalized.attendance_due, undefined);
      assert.equal(finalized.records.find((r) => r.student === student.id).status, "Absent");
      assert.ok(finalized.records.filter((r) => r.student !== student.id).every((r) => r.status === "Present"));
      assert.match(await request("student", "export?course=" + course), /"Absent"/);
      await request("student", "notification-device", { token: "emulator-device" }, 503);

      for (const [ref, qr] of [[passwordRef, false], [qrRef, true]]) {
        await ref.set({
          id: ref.id, course, date, start: "00:00", end: "23:59",
          opens: "00:00", closes: "23:59", room: "Integration test",
          lecturer_id: accounts.lecturer.state.user.id,
          enabled: false, qr, pw: !qr, gps: qr, lat: 5.35, lon: 100.3,
          radius: 100, qr_secret: rotateSecret(),
          password_hash: qr ? null : hashPassword("test-pass"),
          records: [{ student: student.id, name: student.name, status: "Not marked" }],
        });
      }
      await request("student", "checkin", { id: passwordRef.id, password: "test-pass" }, 409);
      await request("lecturer", "toggle", { id: passwordRef.id, enabled: true });
      await request("lecturer", "toggle", { id: passwordRef.id, enabled: true });
      await request("student", "checkin", { id: passwordRef.id, password: "wrong" }, 400);
      await request("student", "checkin", { id: passwordRef.id, password: "test-pass" });
      assert.equal((await passwordRef.get()).data().records[0].status, "Present");
      await request("lecturer", "toggle", { id: passwordRef.id, enabled: false });
      assert.equal((await passwordRef.get()).data().enabled, false);

      await request("lecturer", "toggle", { id: qrRef.id, enabled: true });
      const { token } = await request("lecturer", "qr", { id: qrRef.id });
      await request("student", "checkin", { id: qrRef.id, token }, 400);
      await request("student", "checkin", {
        id: qrRef.id, token,
        location: { latitude: 5.35, longitude: 100.3, accuracy: 10, timestamp: Date.now() },
      });
      assert.equal((await qrRef.get()).data().records[0].status, "Present");

      await request("lecturer", "record", {
        id: qrRef.id, student: student.id, status: "Absent", note: "Test correction",
      });
      await request("student", "review", { id: qrRef.id, reason: "Please review my check-in" });
      assert.equal((await qrRef.get()).data().records[0].status, "Pending Review");
      await request("lecturer", "record", {
        id: qrRef.id, student: student.id, status: "Present", note: "Review accepted",
      });
      const state = await request("student", "state");
      assert.equal(state.sessions.find((s) => s.id === qrRef.id).records[0].status, "Present");
      assert.match(await request("student", "export?course=" + course), /"Present"/);

      await request("lecturer", "announcement", {
        course, category: "Reminder", title, body: "Bring your class materials.",
      });
      const reminder = (await request("student", "state")).announcements.find((a) => a.title === title);
      assert.equal(reminder?.category, "Reminder");
      assert.equal(reminder.is_read, false);
      await request("student", "read", { id: reminder.id });
      const read = (await request("student", "state")).announcements.find((a) => a.id === reminder.id);
      assert.equal(read.is_read, true);
    } finally {
      await Promise.all(fixtures.map((ref) => ref.delete()));
      const reminders = await col("announcements").where("title", "==", title).get();
      for (const reminder of reminders.docs) {
        const receipts = await col("reads").where("announcement", "==", reminder.id).get();
        await Promise.all(receipts.docs.map((receipt) => receipt.ref.delete()));
        await reminder.ref.delete();
      }
    }
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()),
    );
  }
});
