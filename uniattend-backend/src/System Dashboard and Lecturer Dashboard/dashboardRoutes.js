import { Router } from "express";
import { col } from "../User and System Management/firebase.js";
import { authorize, publicSession, role, seconds } from "../Location Verification and Attendance Session Management/attendanceRules.js";
import { csvReport } from "./csvReport.js";
import { registerNotifications } from "./notifications.js";
import { finalizeSession } from "../Location Verification and Attendance Session Management/finalizeAttendance.js";

export const dashboardRoutes = Router();
dashboardRoutes.post("/api/notification-device", registerNotifications);

async function state(u) {
  const courseQuery = u.role === "lecturer"
    ? col("courses").where("lecturer_id", "==", u.id)
    : col("courses");
  const [courseDocs, reads] = await Promise.all([
    courseQuery.get(),
    col("reads").where("student", "==", u.id).get(),
  ]);
  const courses = [];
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
  }
  const courseData = await Promise.all(courses.map(async (c) => {
    const [ss, aa] = await Promise.all([
      col("sessions").where("course", "==", c.code).get(),
      col("announcements").where("course", "==", c.code).get(),
    ]);
    const sessions = [];
    for (const d of ss.docs) {
      if (u.role === "student" && !d.get("records").some((r) => r.student === u.id))
        continue;
      const s = await finalizeSession(d);
      if (s) sessions.push(publicSession({ ...s, id: d.id }, u));
    }
    return {
      sessions,
      announcements: aa.docs.map((d) => ({ ...d.data(), id: d.id })),
    };
  }));
  const sessions = courseData.flatMap((c) => c.sessions);
  const announcements = courseData.flatMap((c) => c.announcements);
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
    role(req.user, "lecturer");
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
