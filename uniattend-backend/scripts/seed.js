import { readFile } from "node:fs/promises";
import { auth, db, col, projectId } from "../src/User and System Management/firebase.js";
import { rotateSecret, stamp } from "../src/Location Verification and Attendance Session Management/attendanceRules.js";
const demo = JSON.parse(
  await readFile(new URL("./seed.json", import.meta.url), "utf8"),
);
// Explicit command only. Server startup never creates accounts or replaces data.
async function account(uid, email, name, role, password) {
  let existing;
  try {
    existing = await auth.getUser(uid);
    if (existing.email !== email)
      throw new Error(
        `UID ${uid} already belongs to another email. Seed stopped.`,
      );
  } catch (e) {
    if (e.code !== "auth/user-not-found") throw e;
    existing = await auth.createUser({
      uid,
      email,
      displayName: name,
      password,
    });
  }
  const ref = col("users").doc(uid);
  await db.runTransaction(async (tx) => {
    const d = await tx.get(ref);
    if (!d.exists)
      tx.create(ref, { name, email, role, matric: uid, seedVersion: 1 });
    else if (d.data().role !== role || d.data().email !== email)
      throw new Error(
        `Profile ${uid} differs from the demo account. Seed stopped.`,
      );
  });
}
async function createMissing(ref, data) {
  return db.runTransaction(async (tx) => {
    const d = await tx.get(ref);
    if (!d.exists) {
      tx.create(ref, data);
      return true;
    }
    return false;
  });
}
try {
  console.log(
    `Seeding demo records in ${projectId}. Existing accounts, passwords and records are preserved.`,
  );
  for (let i = 0; i < demo.coursesData.length; i++) {
    const c = demo.coursesData[i];
    await account(
      "L" + (i + 1),
      `lecturer${i + 1}@uniattend.test`,
      c.lecturer,
      "lecturer",
      "Lecturer123!",
    );
  }
  for (const r of demo.studentRoster)
    await account(
      r.matric,
      r.matric.toLowerCase() + "@uniattend.test",
      r.name,
      "student",
      "Student123!",
    );
  for (let i = 0; i < demo.coursesData.length; i++) {
    const c = demo.coursesData[i];
    await createMissing(col("courses").doc(c.code), {
      code: c.code,
      name: c.name,
      lecturer_id: "L" + (i + 1),
      lecturer: c.lecturer,
      description: "Semester 1 • School of Computer Sciences • 3 credits",
      students: demo.studentRoster.map((r) => ({
        student: r.matric,
        matric: r.matric,
        name: r.name,
      })),
    });
  }
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = Object.fromEntries(dateParts.map((x) => [x.type, x.value]));
  const base = new Date(`${part.year}-${part.month}-${part.day}T00:00:00Z`);
  for (let offset = 0; offset < 14; offset++) {
    const day = new Date(base.getTime() + offset * 86400000),
      date = day.toISOString().slice(0, 10);
    for (const slot of demo.timetableData) {
      if (
        day.toLocaleDateString("en-US", {
          weekday: "long",
          timeZone: "UTC",
        }) !== slot.day
      )
        continue;
      const sid = `seed-${date}-${slot.id}`;
      const c = (await col("courses").doc(slot.code).get()).data();
      const ref = col("sessions").doc(sid);
      // Use the same schedule lock as interactive creation and skip conflicting existing classes.
      await db.runTransaction(async (tx) => {
        const lock = col("locks").doc("schedule");
        await tx.get(lock);
        const exists = await tx.get(ref);
        if (exists.exists) return;
        const others = await tx.get(col("sessions").where("date", "==", date));
        const ids = new Set(c.students.map((s) => s.student));
        if (
          others.docs.some((d) => {
            const s = d.data();
            return (
              slot.start < s.end &&
              slot.end > s.start &&
              (s.lecturer_id === c.lecturer_id ||
                s.records.some((r) => ids.has(r.student)))
            );
          })
        )
          return;
        tx.create(ref, {
          id: sid,
          course: slot.code,
          lecturer_id: c.lecturer_id,
          date,
          start: slot.start,
          end: slot.end,
          room: slot.location,
          opens: slot.start,
          closes: slot.end,
          attendance_due: stamp(date, slot.end),
          enabled: false,
          qr: false,
          gps: false,
          pw: false,
          lat: null,
          lon: null,
          radius: 100,
          password_hash: null,
          qr_secret: rotateSecret(),
          records: c.students.map((r) => ({
            ...r,
            status: "Not marked",
            reason: "",
            review_note: "",
            updated: null,
          })),
        });
        tx.set(lock, { updated: Date.now() / 1000 });
      });
    }
  }
  await createMissing(col("announcements").doc("welcome"), {
    id: "welcome",
    course: "CPC353",
    title: "Welcome to Data Analytics",
    body: "Your timetable is ready. Your lecturer will open attendance during class.",
    category: "Announcement",
    created: Date.now() / 1000,
    version: "seed-1",
  });
  console.log(
    "Demo seed complete. Lecturer: lecturer1@uniattend.test / Lecturer123!; student: st007@uniattend.test / Student123!",
  );
} catch (e) {
  console.error("Seed failed:", e.code || "", e.message);
  process.exitCode = 1;
}
