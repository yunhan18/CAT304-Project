import { col } from "../User and System Management/firebase.js";
import { publicSession } from "./attendanceRules.js";
import { finalizeSession } from "./finalizeAttendance.js";

export async function loadCourseAttendance(course, user) {
  const snapshots = await col("sessions").where("course", "==", course).get();
  const sessions = [];
  const cancelledSessions = [];
  for (const snapshot of snapshots.docs) {
    if (user.role === "lecturer" && snapshot.get("lecturer_id") !== user.id) continue;
    if (user.role === "student" && !(snapshot.get("records") ?? []).some((record) => record.student === user.id))
      continue;
    const session = await finalizeSession(snapshot);
    if (!session) continue;
    if (session.cancelledAt) {
      const { course, date, start, end, room, cancelledAt } = session;
      cancelledSessions.push({ id: snapshot.id, course, date, start, end, room, cancelledAt });
    } else {
      sessions.push(publicSession({ ...session, id: snapshot.id }, user));
    }
  }
  return { sessions, cancelledSessions };
}
