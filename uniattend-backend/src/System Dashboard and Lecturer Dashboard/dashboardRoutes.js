import { Router } from "express";
import { col } from "../User and System Management/firebase.js";
import { authorize, publicSession, seconds } from "../Location Verification and Attendance Session Management/attendanceRules.js";
import { csvReport } from "./csvReport.js";
import { registerNotifications } from "./notifications.js";
import { finalizeSession } from "../Location Verification and Attendance Session Management/finalizeAttendance.js";

export const dashboardRoutes = Router();
dashboardRoutes.post("/api/notification-device", registerNotifications);

async function state(u) {
  const courseDocs = await col("courses").get();
  const courses = [];
  const sessions = [];
  const announcements = [];
  for (const doc of courseDocs.docs) {
    const c = { ...doc.data(), code: doc.id };
    try {
      authorize(u, c);
    } catch (e) {
      if (e.status === 403) continue;
      throw e;
    }
    courses.push({
      ...c,
      students:
        u.role === "lecturer"
          ? c.students.map((r) => ({ id: r.student, name: r.name }))
          : [],
    });
    const [ss, aa] = await Promise.all([
      col("sessions").where("course", "==", c.code).get(),
      col("announcements").where("course", "==", c.code).get(),
    ]);
    for (const d of ss.docs) {
      if (u.role === "student" && !d.data().records.some((r) => r.student === u.id))
        continue;
      const s = await finalizeSession(d);
      if (s) sessions.push(publicSession({ ...s, id: d.id }, u));
    }
    for (const d of aa.docs)
      announcements.push({ ...d.data(), id: d.id, is_read: false });
  }
  const reads = await col("reads").where("student", "==", u.id).get();
  const versions = new Map(
    reads.docs.map((d) => [d.data().announcement, d.data().version]),
  );
  announcements.forEach((a) => (a.is_read = versions.get(a.id) === a.version));
  announcements.sort((a, b) => b.created - a.created);
  sessions.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return {
    user: { id: u.id, name: u.name, role: u.role, email: u.email },
    courses,
    sessions,
    announcements,
    serverTime: seconds(),
  };
}
dashboardRoutes.get("/api/state", async (req, res, next) => {
  try {
    res.json(await state(req.user));
  } catch (e) {
    next(e);
  }
});
dashboardRoutes.get("/api/export", async (req, res, next) => {
  try {
    const st = await state(req.user);
    res
      .type("text/csv")
      .attachment("attendance.csv")
      .send(
        csvReport(
          st.sessions.filter(
            (s) => !req.query.course || s.course === req.query.course,
          ),
        ),
      );
  } catch (e) {
    next(e);
  }
});
