import { col } from "../User and System Management/firebase.js";
import { publicSession } from "./attendanceRules.js";
import { finalizeSession } from "./finalizeAttendance.js";

export async function loadCourseAttendance(course, user) {
  const snapshots = await col("sessions").where("course", "==", course).get();
  const sessions = [];
  for (const snapshot of snapshots.docs) {
    if (snapshot.get("cancelledAt")) continue;
    if (user.role === "student" && !snapshot.get("records").some((record) => record.student === user.id))
      continue;
    const session = await finalizeSession(snapshot);
    if (session && !session.cancelledAt) sessions.push(publicSession({ ...session, id: snapshot.id }, user));
  }
  return sessions;
}
