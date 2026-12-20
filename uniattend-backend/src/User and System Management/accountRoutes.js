import { Router } from "express";
import { col, db } from "./firebase.js";
import { requireProfile } from "./access.js";
import { requireValue } from "../Location Verification and Attendance Session Management/attendanceRules.js";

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

    // Idempotent: an existing profile is never overwritten, only its uid is backfilled.
    await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(profile);

        if (existing.exists) {
            if (existing.get("uid") !== req.uid) transaction.update(profile, { uid: req.uid });
            return;
        }

        transaction.create(profile, {
            ...fields,
            uid: req.uid,
            role,
            idNumber,
            email: req.identity.email,
            status: "Active",
            createdAt: malaysiaDate(),
        });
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
