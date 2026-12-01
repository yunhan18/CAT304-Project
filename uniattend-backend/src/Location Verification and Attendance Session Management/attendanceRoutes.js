import { Router } from "express";
import { createHash, randomInt } from "node:crypto";
import { db, col } from "../User and System Management/firebase.js";
import { notifyStudents } from "../System Dashboard and Lecturer Dashboard/notifications.js";
import {
  requireValue, seconds, id, validId, text, stamp, authorize, role,
  active, hashPassword, rotateSecret, makeQr, validateSession, applyAttendance, setAttendanceEnabled,
} from "./attendanceRules.js";

export const attendanceRoutes = Router();
const passwordAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generatePassword = () =>
  Array.from({ length: 6 }, () => passwordAlphabet[randomInt(passwordAlphabet.length)]).join("");

// Persistent per-user limit, committed before validation so rejected attempts count.
async function attempt(uid, sid) {
  const key = createHash("sha256")
    .update(uid + ":" + sid)
    .digest("hex");
  const ref = col("attempts").doc(key);
  await db.runTransaction(async (tx) => {
    const d = await tx.get(ref),
      a = d.data(),
      now = seconds();
    if (a && a.expires > now)
      requireValue(
        a.count < 20,
        "Too many attempts. Try again in five minutes.",
        429,
      );
    tx.set(ref, {
      count: a && a.expires > now ? a.count + 1 : 1,
      expires: a && a.expires > now ? a.expires : now + 300,
    });
  });
}
attendanceRoutes.post("/api/:action", async (req, res, next) => {
  try {
    const action = req.params.action;
    const data = req.body;
    requireValue(
      data && typeof data === "object" && !Array.isArray(data),
      "Invalid request",
    );
    requireValue(
      [
        "session",
        "remove-session",
        "toggle",
        "qr",
        "session-password",
        "checkin",
        "review",
        "record",
        "announcement",
        "read",
      ].includes(action),
      "Endpoint not found",
      404,
    );
    if (action === "checkin") await attempt(req.uid, validId(data.id));
    const result = await db.runTransaction(async (tx) => {
      // Profiles and course authorization are reread in the same transaction as writes.
      const ud = await tx.get(req.profileRef);
      requireValue(ud.exists, "Profile not found", 403);
      if (req.profileRef.parent.id === col("moduleUsers").id) {
        requireValue(ud.data().status === "Active", "Account is inactive", 403);
      }
      const u = { ...ud.data(), id: ud.id };
      let courseCode,
        old,
        s,
        ref,
        course,
        output = { ok: true },
        recipients = [],
        write = null;
      if (action === "session" || action === "announcement") {
        role(u, "lecturer");
        courseCode = validId(data.course);
        if (data.id) {
          ref = col(action === "session" ? "sessions" : "announcements").doc(
            validId(data.id),
          );
          const d = await tx.get(ref);
          requireValue(d.exists, "Item not found", 404);
          old = { ...d.data(), id: d.id };
          requireValue(
            old.course === courseCode,
            "Course cannot change on an existing item",
          );
        }
      } else if (action === "read") {
        ref = col("announcements").doc(validId(data.id));
        const d = await tx.get(ref);
        requireValue(d.exists, "Announcement not found", 404);
        old = { ...d.data(), id: d.id };
        courseCode = old.course;
      } else {
        ref = col("sessions").doc(validId(data.id));
        const d = await tx.get(ref);
        requireValue(d.exists, "Session not found", 404);
        s = { ...d.data(), id: d.id };
        courseCode = s.course;
      }
      const cd = await tx.get(col("courses").doc(courseCode));
      course = cd.exists ? { ...cd.data(), code: cd.id } : null;
      authorize(u, course);
      if (action === "session") {
        // Serialize scheduling across courses; concurrent creates cannot bypass conflict checks.
        const lock = col("locks").doc("schedule");
        await tx.get(lock);
        const daySessions = await tx.get(
          col("sessions").where("date", "==", String(data.date)),
        );
        const password = data.pw && !data.password &&
          (data.regeneratePassword === true || !old?.pw || !old?.password_hash)
          ? generatePassword()
          : undefined;
        const updated = validateSession(
          password ? { ...data, password } : data,
          old,
          course,
          daySessions.docs.map((d) => ({ ...d.data(), id: d.id })),
        );
        if (password) updated.display_password = password;
        output = { ok: true, id: updated.id };
        write = () => {
          tx.set(col("sessions").doc(updated.id), updated);
          tx.set(lock, { updated: seconds(), nonce: id() });
        };
      } else if (action === "announcement") {
        const title = text(data.title, 1, 150, "Title"),
          body = text(data.body, 1, 5000, "Message");
        requireValue(
          ["Announcement", "Reminder"].includes(data.category),
          "Invalid category",
        );
        const aid = old?.id || id();
        recipients = course.students.map((student) => student.student);
        write = () =>
          tx.set(col("announcements").doc(aid), {
            id: aid,
            course: courseCode,
            title,
            body,
            category: data.category,
            created: seconds(),
            version: id(),
          });
      } else if (action === "read") {
        const rid = createHash("sha256")
          .update(u.id + ":" + old.id)
          .digest("hex");
        write = () =>
          tx.set(col("reads").doc(rid), {
            student: u.id,
            announcement: old.id,
            version: old.version,
          });
      } else if (action === "remove-session") {
        role(u, "lecturer");
        write = () => tx.delete(ref);
      } else if (action === "qr") {
        role(u, "lecturer");
        output = makeQr(s);
      } else if (action === "session-password") {
        role(u, "lecturer");
        requireValue(s.pw && active(s), "Password available only while attendance is open", 409);
        if (!s.display_password && data.replaceLegacy === true) {
          s.display_password = generatePassword();
          s.password_hash = hashPassword(s.display_password);
          write = () => tx.set(ref, s);
        }
        output = { password: s.display_password ?? null };
      } else if (action === "toggle") {
        role(u, "lecturer");
        const now = seconds();
        requireValue(now < stamp(s.date, s.closes), "Attendance window has ended");
        const enabled = data.enabled ?? !s.enabled;
        requireValue(typeof enabled === "boolean", "Invalid attendance setting");
        if (s.enabled !== enabled) {
          setAttendanceEnabled(s, enabled, now);
          s.qr_secret = rotateSecret();
          write = () => tx.set(ref, s);
        }
      } else {
        applyAttendance(s, u, action, data);
        write = () => tx.set(ref, s);
      }
      // No reads occur after this point (Firestore transaction requirement).
      if (write) {
        write();
        tx.set(col("audit").doc(), {
          actor: u.id,
          action,
          target: data.id || courseCode,
          created: seconds(),
        });
      }
      return { output, recipients };
    });
    if (result.recipients.length) {
      try {
        await notifyStudents(result.recipients);
      } catch (error) {
        console.warn("UniAttend could not deliver a push notification:", error.code || error.name);
      }
    }
    res.json(result.output);
  } catch (e) {
    next(e);
  }
});
