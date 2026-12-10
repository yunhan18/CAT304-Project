import { Router } from "express";
import { col, db } from "./firebase.js";
import { requireProfile } from "./access.js";
import { requireValue } from "../Location Verification and Attendance Session Management/attendanceRules.js";

export const accountRoutes = Router();

function profileFields(body) {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const department = typeof body?.department === "string" ? body.department.trim() : "";

    requireValue(
        name && name.length <= 120 && department.length <= 120,
        "Enter a name and a valid department",
        400,
    );

    return { name, department };
}

accountRoutes.post("/api/account/register", async (req, res) => {
    const fields = profileFields(req.body);
    const { role } = req.body;
    const idNumber = typeof req.body.idNumber === "string"
        ? req.body.idNumber.trim().toUpperCase()
        : "";

    requireValue(
        ["student", "lecturer"].includes(role),
        "Choose a valid account type",
        400,
    );
    requireValue(idNumber && idNumber.length <= 64, "Enter a valid ID number", 400);
    requireValue(req.identity.email, "This sign-in has no email address", 400);
    const domain = role === "student" ? "student.usm.my" : "usm.my";
    const emailParts = req.identity.email.trim().toLowerCase().split("@");
    requireValue(
        emailParts.length === 2 && emailParts[0] && emailParts[1] === domain,
        `Use your @${domain} email address to sign up.`,
        400,
    );

    const profile = col("users").doc(req.uid);

    await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(profile);

        if (existing.exists) {
            if (existing.get("uid") !== req.uid) {
                transaction.update(profile, { uid: req.uid });
            }
            return;
        }

        transaction.create(profile, {
            ...fields,
            uid: req.uid,
            role,
            idNumber,
            email: req.identity.email,
            status: "Active",
            createdAt: new Date().toISOString().slice(0, 10),
        });
    });

    res.json({ ok: true, uid: req.uid });
});

accountRoutes.post("/api/account/profile", requireProfile, async (req, res) => {
    if (req.user.role === "student") {
        const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
        requireValue(name && name.length <= 120, "Enter a valid display name", 400);
        await req.profileRef.update({ name, uid: req.uid });
    } else {
        const fields = profileFields(req.body);
        await req.profileRef.update({ ...fields, uid: req.uid, email: req.user.email });
    }

    res.json({ ok: true });
});
