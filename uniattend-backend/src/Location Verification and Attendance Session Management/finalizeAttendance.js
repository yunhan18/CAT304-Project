import { FieldValue } from "firebase-admin/firestore";
import { col, db } from "../User and System Management/firebase.js";
import { seconds, stamp } from "./attendanceRules.js";

function needsFinalizing(session, now) {
  return session && stamp(session.date, session.closes) <= now &&
    (session.attendance_due != null || session.records.some((record) => record.status === "Not marked"));
}

export async function finalizeSession(snapshot, now = seconds()) {
  const original = snapshot.data();
  if (!needsFinalizing(original, now)) return original;
  return db.runTransaction(async (transaction) => {
    const current = await transaction.get(snapshot.ref);
    const session = current.data();
    if (!needsFinalizing(session, now)) return session;

    const updated = stamp(session.date, session.closes);
    const records = session.records.map((record) =>
      record.status === "Not marked" ? { ...record, status: "Absent", updated } : record,
    );
    transaction.update(snapshot.ref, { records, attendance_due: FieldValue.delete() });
    return { ...session, records };
  });
}

export async function finalizeExpiredAttendance(now = seconds()) {
  const due = await col("sessions").where("attendance_due", "<=", now).get();
  for (const snapshot of due.docs) await finalizeSession(snapshot, now);
}
