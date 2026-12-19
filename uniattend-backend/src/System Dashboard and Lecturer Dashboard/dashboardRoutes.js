import { Router } from "express";
import { col } from "../User and System Management/firebase.js";
import { authorize, seconds } from "../Location Verification and Attendance Session Management/attendanceRules.js";
import { registerNotifications } from "./notifications.js";
import { loadCourseAttendance } from "../Location Verification and Attendance Session Management/attendanceState.js";

export const dashboardRoutes = Router();
dashboardRoutes.post("/api/notification-device", registerNotifications);

export async function loadDashboardState(u) {
  const [courseRows, reads] = await Promise.all([
    u.role === "lecturer"
      ? Promise.all([
        col("courses").where("lecturer_id", "==", u.id).get(),
        col("courses").where("lecturer_second_half_id", "==", u.id).get(),
      ])
      : col("courses").get(),
    col("reads").where("student", "==", u.id).get(),
  ]);
  const courseDocs = u.role === "lecturer"
    ? [...new Map(courseRows.flatMap((rows) => rows.docs).map((doc) => [doc.id, doc])).values()]
    : courseRows.docs;
  const courses = [];
  for (const doc of courseDocs) {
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
          ? (c.students ?? []).map((r) => ({ id: r.student, name: r.name }))
          : [],
    });
  }
  const courseData = await Promise.all(courses.map(async (c) => {
    const [attendance, aa] = await Promise.all([
      loadCourseAttendance(c.code, u),
      col("announcements").where("course", "==", c.code).get(),
    ]);
    return {
      ...attendance,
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
    user: { id: u.id, name: u.name, role: u.role, email: u.email, idNumber: u.idNumber, department: u.department },
    courses,
    sessions,
    cancelledSessions: courseData.flatMap((c) => c.cancelledSessions),
    announcements,
    serverTime: seconds(),
  };
}
dashboardRoutes.get("/api/state", async (req, res, next) => {
  try {
    res.json(await loadDashboardState(req.user));
  } catch (e) {
    next(e);
  }
});
