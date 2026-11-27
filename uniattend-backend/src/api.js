import express from "express";
import { createHash } from "node:crypto";
import { db, auth, col } from "./firebase.js";
import {
  ApiError,
  requireValue,
  seconds,
  id,
  validId,
  text,
  stamp,
  authorize,
  role,
  rotateSecret,
  makeQr,
  publicSession,
  validateSession,
  applyAttendance,
  csvReport,
} from "./domain.js";

export const app = express();
app.disable("x-powered-by");
const allowed = new Set(
  (
    process.env.ALLOWED_ORIGINS ||
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,https://cat304-project-9a232.web.app,https://cat304-project-9a232.firebaseapp.com"
  )
    .split(",")
    .map((x) => x.trim()),
);
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  const origin = req.get("Origin");
  if (origin && !allowed.has(origin))
    return res.status(403).json({ error: "Origin not allowed" });
  if (origin) {
    res.set("Access-Control-Allow-Origin", origin);
    res.vary("Origin");
    res.set(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type, X-UniAttend",
    );
    res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "64kb" }));
app.get("/api/health", (req, res) =>
  res.json({ ok: true, service: "UniAttend Firebase API" }),
);
app.use("/api", async (req, res, next) => {
  try {
    const token = req.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
    requireValue(token, "Please sign in", 401);
    let decoded;
    try {
      decoded = await auth.verifyIdToken(token, true);
    } catch {
      throw new ApiError("Your session expired. Please sign in again.", 401);
    }
    req.uid = decoded.uid;
    const snap = await col("users").doc(decoded.uid).get();
    requireValue(
      snap.exists,
      "Account has no UniAttend profile. Ask the project administrator to provision your account.",
      403,
    );
    req.user = { ...snap.data(), id: decoded.uid };
    requireValue(
      ["student", "lecturer"].includes(req.user.role),
      "Account has no valid role",
      403,
    );
    if (req.method === "POST")
      requireValue(
        req.get("X-UniAttend") === "1",
        "Missing request header",
        403,
      );
    next();
  } catch (e) {
    next(e);
  }
});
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
      const s = { ...d.data(), id: d.id };
      if (u.role === "student" && !s.records.some((r) => r.student === u.id))
        continue;
      sessions.push(publicSession(s, u));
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
app.get("/api/state", async (req, res, next) => {
  try {
    res.json(await state(req.user));
  } catch (e) {
    next(e);
  }
});
app.get("/api/export", async (req, res, next) => {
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
app.post("/api/:action", async (req, res, next) => {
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
        "toggle",
        "qr",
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
      const ud = await tx.get(col("users").doc(req.uid));
      requireValue(ud.exists, "Profile not found", 403);
      const u = { ...ud.data(), id: ud.id };
      let courseCode,
        old,
        s,
        ref,
        course,
        output = { ok: true },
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
        const updated = validateSession(
          data,
          old,
          course,
          daySessions.docs.map((d) => ({ ...d.data(), id: d.id })),
        );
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
      } else if (action === "qr") {
        role(u, "lecturer");
        output = makeQr(s);
      } else if (action === "toggle") {
        role(u, "lecturer");
        requireValue(seconds() < stamp(s.date, s.end), "Session has ended");
        const enabled = data.enabled ?? !s.enabled;
        requireValue(typeof enabled === "boolean", "Invalid attendance setting");
        if (s.enabled !== enabled) {
          s.enabled = enabled;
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
      return output;
    });
    res.json(result);
  } catch (e) {
    next(e);
  }
});
app.use((req, res) => res.status(404).json({ error: "Endpoint not found" }));
app.use((err, req, res, next) => {
  if (err instanceof ApiError)
    return res.status(err.status).json({ error: err.message });
  if (err.type === "entity.parse.failed")
    return res.status(400).json({ error: "Invalid JSON" });
  if (err.type === "entity.too.large")
    return res.status(413).json({ error: "Request too large" });
  console.error("API error:", err.code || err.name, err.message);
  res
    .status(503)
    .json({
      error:
        "Firebase backend unavailable. Check server credentials, Firestore setup and the backend log.",
    });
});
