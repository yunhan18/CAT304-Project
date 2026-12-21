import express from "express";
import { auth, col } from "./firebase.js";
import { ApiError, requireValue } from "../Location Verification and Attendance Session Management/attendanceRules.js";

// Local dev servers plus the deployed Firebase Hosting origins.
const DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:5175",
    "http://127.0.0.1:5175",
    "https://cat304-project-9a232.web.app",
    "https://cat304-project-9a232.firebaseapp.com",
];

// Installs security headers, origin checks (CORS), JSON parsing and Firebase token auth.
export function configureAccess(app) {
    app.disable("x-powered-by");
    const allowed = new Set(
        (process.env.ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(","))
            .split(",")
            .map((origin) => origin.trim()),
    );

    app.use((req, res, next) => {
        res.set("Cache-Control", "no-store");
        res.set("X-Content-Type-Options", "nosniff");

        // Requests without an Origin header (e.g. curl, same-origin) pass through.
        const origin = req.get("Origin");
        if (origin && !allowed.has(origin)) {
            return res.status(403).json({ error: "Origin not allowed" });
        }
        if (origin) {
            res.set("Access-Control-Allow-Origin", origin);
            res.vary("Origin");
            res.set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-UniAttend");
            res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        }
        if (req.method === "OPTIONS") return res.sendStatus(204);
        next();
    });

    app.use(express.json({ limit: "64kb" }));
    app.get("/api/health", (req, res) => res.json({ ok: true, service: "UniAttend Firebase API" }));

    // Every other /api route requires a valid (non-revoked) Firebase ID token.
    app.use("/api", async (req, res, next) => {
        try {
            const token = req.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
            requireValue(token, "Please sign in", 401);
            try {
                req.identity = await auth.verifyIdToken(token, true);
            } catch {
                throw new ApiError("Your session expired. Please sign in again.", 401);
            }
            req.uid = req.identity.uid;

            // Custom header on POSTs blocks simple cross-site form submissions (CSRF).
            if (req.method === "POST") {
                requireValue(req.get("X-UniAttend") === "1", "Missing request header", 403);
            }
            next();
        } catch (e) {
            next(e);
        }
    });
}

// Loads the caller's Firestore profile and attaches it as req.user / req.profileRef.
export async function requireProfile(req, res, next) {
    try {
        const snap = await col("users").doc(req.uid).get();
        requireValue(
            snap.exists,
            "This account has no UniAttend profile. Use Sign Up with the same email and password to finish setting up your profile.",
            403,
        );
        const profile = snap.data();
        // A missing status is treated as Active (older profiles).
        requireValue(profile.status === undefined || profile.status === "Active", "Account is inactive", 403);

        req.profileRef = snap.ref;
        req.user = { ...profile, id: req.uid, email: req.identity.email || profile.email };
        requireValue(
            ["student", "lecturer", "admin"].includes(req.user.role),
            "Account has no valid role",
            403,
        );
        next();
    } catch (e) {
        next(e);
    }
}
