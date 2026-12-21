import { Router } from "express";
import { col, db } from "./firebase.js";
import { requireProfile } from "./access.js";
import { id, requireValue, seconds, stamp } from "../Location Verification and Attendance Session Management/attendanceRules.js";

export const accountRoutes = Router();

// Trims strings; anything else becomes "".
const clean = (value) => (typeof value === "string" ? value.trim() : "");

// Current calendar date ("YYYY-MM-DD") in Malaysia time (UTC+8).
const malaysiaDate = () => new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Validates the editable profile fields shared by sign-up and profile updates.
function profileFields(body) {
    const name = clean(body?.name);
    const department = clean(body?.department);

    requireValue(
        name && name.length <= 120 && department.length <= 120,
        "Enter a name and a valid department",
        400,
    );

    return { name, department };
}

// Creates the Firestore profile right after the Firebase Auth account is created.
accountRoutes.post("/api/account/register", async (req, res) => {
    const body = req.body ?? {};
    const fields = profileFields(body);
    const { role } = body;
    const idNumber = clean(body.idNumber).toUpperCase();

    requireValue(["student", "lecturer"].includes(role), "Choose a valid account type", 400);
    requireValue(idNumber && idNumber.length <= 64, "Enter a valid ID number", 400);
    requireValue(req.identity.email, "This sign-in has no email address", 400);

    // Students must use @student.usm.my, lecturers @usm.my.
    const domain = role === "student" ? "student.usm.my" : "usm.my";
    const [local, emailDomain, ...extra] = req.identity.email.trim().toLowerCase().split("@");
    requireValue(
        local && emailDomain === domain && extra.length === 0,
        `Use your @${domain} email address to sign up.`,
        400,
    );

    const profile = col("users").doc(req.uid);
    const enrollmentRef = role === "student"
        ? db.collection("uniattendEnrollments").doc(idNumber)
        : null;

    // Idempotent: an existing profile is never overwritten, only its uid is backfilled.
    // If the student's matric was pre-enrolled by an admin, also attach them to those courses.
    await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(profile);
        const enrollmentDoc = enrollmentRef ? await transaction.get(enrollmentRef) : null;
        const enrolledCodes = enrollmentDoc?.exists && Array.isArray(enrollmentDoc.get("courses"))
            ? enrollmentDoc.get("courses")
            : [];

        let lock = null;
        let courseDocs = [];
        let upcomingSessions = [];
        if (enrolledCodes.length) {
            lock = col("locks").doc("schedule");
            await transaction.get(lock);
            courseDocs = await transaction.getAll(...enrolledCodes.map((code) => col("courses").doc(code)));
            const sessionsSnap = await transaction.get(col("sessions").where("date", ">=", malaysiaDate()));
            const codeSet = new Set(enrolledCodes);
            const now = seconds();
            upcomingSessions = sessionsSnap.docs.filter((doc) => {
                const session = doc.data();
                return codeSet.has(session.course) &&
                    !session.cancelledAt && !session.attendance_opened &&
                    now < Math.min(stamp(session.date, session.start), stamp(session.date, session.opens));
            });
        }

        const studentName = existing.exists ? (existing.get("name") || fields.name || req.uid) : (fields.name || req.uid);

        if (existing.exists) {
            if (existing.get("uid") !== req.uid) transaction.update(profile, { uid: req.uid });
        } else {
            transaction.create(profile, {
                ...fields,
                uid: req.uid,
                role,
                idNumber,
                email: req.identity.email,
                status: "Active",
                createdAt: malaysiaDate(),
            });
        }

        let scheduleTouched = false;
        for (const doc of courseDocs) {
            if (!doc.exists) continue;
            const students = doc.get("students") ?? [];
            if (students.some((member) => member.student === req.uid)) continue;
            transaction.update(doc.ref, {
                students: [...students, { student: req.uid, name: studentName }],
            });
            scheduleTouched = true;
        }
        for (const doc of upcomingSessions) {
            const records = doc.get("records") ?? [];
            if (records.some((record) => record.student === req.uid)) continue;
            transaction.update(doc.ref, {
                records: [
                    ...records,
                    { student: req.uid, name: studentName, status: "Not marked", reason: "", review_note: "", updated: null },
                ],
            });
            scheduleTouched = true;
        }
        if (scheduleTouched && lock) transaction.set(lock, { nonce: id() });
    });

    res.json({ ok: true, uid: req.uid });
});

// Students may only change their display name; lecturers/admins also change their department.
accountRoutes.post("/api/account/profile", requireProfile, async (req, res) => {
    const body = req.body ?? {};
    if (req.user.role === "student") {
        const name = clean(body.name);
        requireValue(name && name.length <= 120, "Enter a valid display name", 400);
        await req.profileRef.update({ name, uid: req.uid });
    } else {
        const fields = profileFields(body);
        await req.profileRef.update({ ...fields, uid: req.uid, email: req.user.email });
    }

    res.json({ ok: true });
});
