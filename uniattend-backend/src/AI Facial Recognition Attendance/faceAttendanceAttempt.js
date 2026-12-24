import { createHash } from "node:crypto";

import {
    requireValue,
    seconds,
    active
} from "../Location Verification and Attendance Session Management/attendanceRules.js";


// Preliminary attendance validity period
export const FACE_ATTENDANCE_ATTEMPT_TTL_SECONDS = 120;

const CLEANUP_INTERVAL_SECONDS = 60;

const CLEANUP_BATCH_SIZE = 50;

let nextCleanupAt = 0;

let cleanupRunning = false;


// Generate a unique document key for each student and session
export function faceAttendanceAttemptKey(
    studentId,
    sessionId
) {

    return createHash("sha256")
        .update(JSON.stringify([
            studentId,
            sessionId
        ]))
        .digest("hex");
}


// Identify the current attendance session configuration
export function getFaceAttendanceSessionRevision(session) {

    requireValue(
        typeof session.qr_secret === "string" &&
            session.qr_secret.length > 0,
        "Session configuration is unavailable.",
        409
    );

    const configuration = [

        session.qr_secret,

        session.password_hash ?? null,

        session.course,

        session.date,

        session.start,

        session.end,

        session.opens,

        session.closes,

        session.enabled,

        session.noRestriction ?? false,

        session.qr,

        session.qrMode ?? null,

        session.gps,

        session.pw,

        session.face ?? false,

        session.lat ?? null,

        session.lon ?? null,

        session.radius ?? null

    ];

    return createHash("sha256")
        .update(JSON.stringify(configuration))
        .digest("hex");
}

// Validate preliminary attendance attempt
export function validatePreparedFaceAttendanceAttempt(
    attempt,
    studentId,
    sessionId,
    attemptId,
    session,
    now = seconds()
) {

    // Validate attempt ownership and identity
    requireValue(
        attempt &&
            typeof attemptId === "string" &&
            attempt.attemptId === attemptId &&
            attempt.studentId === studentId &&
            attempt.sessionId === sessionId,
        "Invalid attendance attempt.",
        409
    );

    // Prevent reuse of completed attempts
    requireValue(
        attempt.state === "prepared",
        "Attendance attempt is no longer available.",
        409
    );

    // Validate attempt expiry
    requireValue(
        Number.isFinite(attempt.expiresAt) &&
            now < attempt.expiresAt,
        "Attendance attempt has expired. Please try again.",
        409
    );

    // Validate current attendance session
    requireValue(
        session &&
            session.id === sessionId &&
            !session.cancelledAt &&
            session.face === true &&
            active(session, now),
        "Facial attendance verification is unavailable for this session.",
        409
    );

    // Reject attempts created before session settings changed
    requireValue(
        attempt.sessionRevision ===
            getFaceAttendanceSessionRevision(session),
        "Attendance session settings have changed. Please try again.",
        409
    );

    return attempt;
}

// Delete expired preliminary attendance attempts
async function cleanupExpiredFaceAttendanceAttempts(db) {

    const now = seconds();

    const snapshot = await db
        .collection("uniattendFaceAttendanceAttempts")
        .where("expiresAt", "<=", now)
        .limit(CLEANUP_BATCH_SIZE)
        .get();

    if (snapshot.empty) {

        return 0;
    }

    return db.runTransaction(async tx => {

        // Re-read documents to avoid deleting replaced attempts
        const documents = await tx.getAll(
            ...snapshot.docs.map(document => document.ref)
        );

        let deleted = 0;

        for (const document of documents) {

            if (!document.exists) {

                continue;
            }

            const expiresAt = document.get("expiresAt");

            if (
                Number.isFinite(expiresAt) &&
                expiresAt <= now
            ) {

                tx.delete(document.ref);

                deleted++;
            }
        }

        return deleted;
    });
}

// Schedule bounded cleanup without delaying attendance requests
export function scheduleFaceAttendanceAttemptCleanup(db) {

    const now = seconds();

    if (
        cleanupRunning ||
        now < nextCleanupAt
    ) {

        return;
    }

    cleanupRunning = true;

    nextCleanupAt = now + CLEANUP_INTERVAL_SECONDS;

    void cleanupExpiredFaceAttendanceAttempts(db)

        .catch(error => {

            console.warn(
                "Facial attendance attempt cleanup failed:",
                error.code || error.name
            );

        })

        .finally(() => {

            cleanupRunning = false;

        });
}