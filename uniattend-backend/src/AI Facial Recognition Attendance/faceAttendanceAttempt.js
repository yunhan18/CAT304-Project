import { createHash } from "node:crypto";

import {
    requireValue,
    seconds,
    active
} from "../Location Verification and Attendance Session Management/attendanceRules.js";


// Preliminary attendance validity period
export const FACE_ATTENDANCE_ATTEMPT_TTL_SECONDS = 120;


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