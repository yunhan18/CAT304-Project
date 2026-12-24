
import express, { Router } from "express";

import {
    db,
    col
} from "../User and System Management/firebase.js";

import {
    requireValue,
    validId,
    authorize,
    seconds
} from "../Location Verification and Attendance Session Management/attendanceRules.js";

import {
    createFaceRepository
} from "./faceRepository.js";

import {
    extractEmbedding,
    verifyFace
} from "./faceService.js";

import {
    faceRateLimiter,
    faceChallengeRateLimiter
} from "./faceRateLimiter.js";

import {
    createFaceChallenge,
    consumeFaceChallenge
} from "./faceChallenge.js";

import {
    extractLiveEmbedding,
    LiveFaceServiceError
} from "./faceLiveService.js";

import {
    compareFaceEmbeddings
} from "./faceIdentity.js";

import {
    createFaceReplayGuard
} from "./faceReplayGuard.js";

import {
    faceAttendanceAttemptKey,
    validatePreparedFaceAttendanceAttempt
} from "./faceAttendanceAttempt.js";


// Initialize router and repository
export const faceRoutes = Router();

// Prevent caching of facial recognition API responses
faceRoutes.use("/api/face", (req, res, next) => {

    res.set("Cache-Control", "no-store");

    next();

});

const repository = createFaceRepository(db);

const replayGuard = createFaceReplayGuard();

const TEST_CONSENT_VERSION = "test-v1";

const STORAGE_TEST_CONSENT_VERSION = "test-storage-v1";

const VERIFICATION_TEST_CONSENT_VERSION = "test-verify-v1";

const LIVE_TEST_CONSENT_VERSION = "test-live-v1";

const LIVE_STORAGE_CONSENT_VERSION = "test-live-storage-v1";

const LIVE_VERIFICATION_CONSENT_VERSION = "test-live-verify-v1";

const APPLICATION_ENROLLMENT_CONSENT_VERSION = "face-enrollment-v1";

const APPLICATION_ATTENDANCE_CONSENT_VERSION = "face-attendance-v1";

const imageParser = express.raw({
    type: "image/jpeg",
    limit: "5mb"
});

const videoParser = express.raw({

    type: "video/webm",

    limit: "5mb",

    inflate: false

});

// Ensure only active students can access facial functions
function requireStudent(req, res, next) {

    requireValue(
        req.user?.role === "student",
        "Student access required.",
        403
    );

    requireValue(
        req.user.status === "Active",
        "Account is inactive.",
        403
    );

    next();
}

// Restrict facial recognition test endpoints
// to explicitly enabled development environments
function requireDevelopmentFaceTesting(req, res, next) {

    requireValue(
        process.env.NODE_ENV === "development" &&

        process.env.FACE_DEVELOPMENT_TEST_MODE === "true" &&

        process.env.FACE_ENROLLMENT_ENABLED !== "true",

        "Facial recognition development testing is disabled.",

        403
    );

    next();
}

// Check whether application facial enrollment is enabled
function isApplicationEnrollmentEnabled() {

    return (

        process.env.FACE_ENROLLMENT_ENABLED === "true" &&

        process.env.FACE_DEVELOPMENT_TEST_MODE !== "true"

    );
}


// Restrict application enrollment to enabled environments
function requireApplicationEnrollment(req, res, next) {

    requireValue(

        isApplicationEnrollmentEnabled(),

        "Facial enrollment is currently unavailable.",

        403

    );

    next();
}

// Enable live facial recognition testing
function requireLiveFaceTesting(req, res, next) {

    res.set("Cache-Control", "no-store");

    requireValue(
        process.env.FACE_LIVE_TEST_MODE === "true",
        "Live facial recognition testing is disabled.",
        403
    );

    next();
}

// Disable legacy JPEG testing when live testing is enabled
function requireLegacyImageTesting(req, res, next) {

    requireValue(
        process.env.FACE_LIVE_TEST_MODE !== "true",

        "Legacy JPEG facial testing is disabled during live video testing.",

        403
    );

    next();
}

// Validate live facial recognition requests
function validateLiveFaceRequest(purpose) {

    return (req, res, next) => {

        const registration =
            purpose === "registration";


        const testEnabled = registration

            ? process.env.FACE_REGISTRATION_TEST_MODE

            : process.env.FACE_VERIFICATION_TEST_MODE;


        const allowedUid = registration

            ? process.env.FACE_REGISTRATION_TEST_UID

            : process.env.FACE_VERIFICATION_TEST_UID;


        requireValue(
            testEnabled === "true",
            "Facial testing is disabled for this purpose.",
            403
        );


        requireValue(
            allowedUid && req.uid === allowedUid,
            "This account is not authorized for live facial testing.",
            403
        );


        let expectedConsentVersion;


        if (registration) {

            // Require an explicit registration mode
            requireValue(
                req.query.mode === "extract-test" ||
                req.query.mode === "write-test",
                "Invalid facial registration test mode.",
                400
            );


            const writeTest =
                req.query.mode === "write-test";


            // Restrict Firebase write testing
            if (writeTest) {

                requireValue(
                    process.env.FACE_REGISTRATION_WRITE_TEST_MODE
                        === "true",

                    "Facial profile storage testing is disabled.",

                    403
                );
            }


            expectedConsentVersion = writeTest

                ? LIVE_STORAGE_CONSENT_VERSION

                : LIVE_TEST_CONSENT_VERSION;

        } else {

            expectedConsentVersion =
                LIVE_VERIFICATION_CONSENT_VERSION;
        }


        // Require the appropriate consent version
        requireValue(
            req.query.consentVersion === expectedConsentVersion,
            "Facial video processing consent is required.",
            400
        );


        // Accept only WebM video
        requireValue(
            req.is("video/webm"),
            "Only WebM videos are supported.",
            415
        );


        next();
    };
}

// Validate video and consume a server-issued challenge
function prepareLiveChallenge(req, res, purpose) {

    const videoBuffer = req.body;


    // Validate video content
    if (
        !Buffer.isBuffer(videoBuffer) ||
        videoBuffer.length < 4 ||
        videoBuffer.length > 5 * 1024 * 1024
    ) {

        res.status(400).json({

            error: "Valid liveness video is required.",

            reasonCode: "INVALID_VIDEO"

        });

        return null;
    }


    // Preliminary WebM signature check
    if (
        videoBuffer[0] !== 0x1A ||
        videoBuffer[1] !== 0x45 ||
        videoBuffer[2] !== 0xDF ||
        videoBuffer[3] !== 0xA3
    ) {

        res.status(400).json({

            error: "Invalid WebM video.",

            reasonCode: "INVALID_VIDEO"

        });

        return null;
    }


    // Validate and consume challenge before asynchronous processing
    const challenge = consumeFaceChallenge(
        req.uid,
        purpose,
        req.query.challengeId
    );


    if (!challenge) {

        res.status(400).json({

            error:
                "Liveness challenge is invalid, expired or already used.",

            reasonCode: "INVALID_CHALLENGE"

        });

        return null;
    }


    return challenge;
}

// Detect duplicate liveness video submissions
function validateLiveVideoReplay(req, res) {

    const result = replayGuard.reserveVideo(
        req.body
    );


    if (result.allowed) {

        return true;
    }


    if (result.reasonCode === "VIDEO_REPLAY") {

        res.status(409).json({

            error:
                "This liveness video has already been submitted. " +
                "Please record a new video.",

            reasonCode: "VIDEO_REPLAY"

        });

        return false;
    }


    res.status(503).json({

        error:
            "Facial recognition replay protection is temporarily busy.",

        reasonCode: result.reasonCode

    });


    return false;
}

// Handle structured AI service errors
function respondLiveServiceError(res, error) {

    if (!(error instanceof LiveFaceServiceError)) {

        throw error;
    }


    const statusCodes = {

        INVALID_VIDEO: 400,

        INVALID_CHALLENGE: 400,

        AI_BUSY: 429,

        AI_UNAVAILABLE: 503,

        AI_INVALID_RESPONSE: 502

    };


    const statusCode =
        statusCodes[error.code] || 503;


    return res.status(statusCode).json({

        error: error.message,

        reasonCode: error.code

    });
}


// Return a failed liveness or identity consistency result
function respondLiveFailure(
    res,
    result,
    purpose,
    testMode = true
) {

    const message =
        result.reasonCode === "IDENTITY_INCONSISTENT"

            ? "Facial identity was inconsistent during the recording."

            : "Liveness challenges were not completed successfully.";


    return res.json({

        ok: true,

        testMode: testMode,

        passed: false,

        ...(purpose === "registration"
            ? { registered: false }
            : { verified: false }),

        livenessPassed: result.livenessPassed,

        identityConsistent: result.identityConsistent,

        reasonCode: result.reasonCode,

        message: message

    });
}

// Ensure application facial attendance is enabled
function requireApplicationFaceAttendance(req, res, next) {

    requireValue(
        process.env.FACE_ATTENDANCE_ENABLED === "true" &&
            process.env.FACE_DEVELOPMENT_TEST_MODE !== "true",
        "Facial attendance verification is unavailable.",
        403
    );

    next();
}

// Retrieve the latest attendance and facial profile information
async function loadFaceAttendanceContext(
    tx,
    req,
    sessionId,
    attemptId
) {

    requireValue(
        process.env.FACE_ATTENDANCE_ENABLED === "true" &&
            process.env.FACE_DEVELOPMENT_TEST_MODE !== "true",
        "Facial attendance verification is unavailable.",
        403
    );

    const sessionRef = col("sessions").doc(sessionId);

    const attemptRef = db
        .collection("uniattendFaceAttendanceAttempts")
        .doc(
            faceAttendanceAttemptKey(req.uid, sessionId)
        );

    const faceRef = repository.getFaceProfileReference(
        req.uid
    );

    // Read the latest documents
    const accountDoc = await tx.get(req.profileRef);

    const sessionDoc = await tx.get(sessionRef);

    const attemptDoc = await tx.get(attemptRef);

    const faceDoc = await tx.get(faceRef);

    // Validate the student's account
    requireValue(
        accountDoc.exists &&
            accountDoc.get("role") === "student" &&
            accountDoc.get("status") === "Active",
        "Student account is no longer active.",
        403
    );

    requireValue(
        sessionDoc.exists,
        "Attendance session not found.",
        404
    );

    const session = {
        ...sessionDoc.data(),
        id: sessionDoc.id
    };

    const attempt = validatePreparedFaceAttendanceAttempt(
        attemptDoc.data(),
        req.uid,
        sessionId,
        attemptId,
        session
    );

    // Validate current course enrollment
    const courseDoc = await tx.get(
        col("courses").doc(validId(session.course))
    );

    authorize(
        {
            ...accountDoc.data(),
            id: req.uid
        },
        courseDoc.exists
            ? { ...courseDoc.data(), code: courseDoc.id }
            : null
    );

    // Validate the student's attendance record
    const record = session.records.find(
        r => r.student === req.uid
    );

    requireValue(
        record,
        "Student not on session roster.",
        403
    );

    requireValue(
        ["Not marked", "Absent"].includes(record.status),
        "Attendance already recorded or pending.",
        409
    );

    // Require an actual application facial profile
    requireValue(
        faceDoc.exists,
        "Please register your face before taking facial attendance.",
        409
    );

    requireValue(
        faceDoc.get("consentVersion") ===
            APPLICATION_ENROLLMENT_CONSENT_VERSION,
        "Please replace your old testing facial profile.",
        409
    );

    return {

        session,

        sessionRef,

        attempt,

        attemptRef,

        faceDoc,

        record

    };
}

// Bind the challenge to the attendance attempt and profile version
function getFaceAttendanceChallengePurpose(context) {

    const version = context.faceDoc.updateTime;

    return [

        "attendance",

        context.session.id,

        context.attempt.attemptId,

        version.seconds,

        version.nanoseconds

    ].join(":");
}

// Record unsuccessful facial verification without changing attendance
async function recordFailedFaceAttendance(
    req,
    sessionId,
    attemptId,
    originalContext,
    reasonCode
) {

    await db.runTransaction(async tx => {

        const latest = await loadFaceAttendanceContext(
            tx,
            req,
            sessionId,
            attemptId
        );

        requireValue(
            latest.faceDoc.updateTime.isEqual(
                originalContext.faceDoc.updateTime
            ),
            "Facial profile has changed. Please try again.",
            409
        );

        latest.record.faceVerification = {

            status: "Not verified",

            attemptedAt: seconds(),

            reasonCode: reasonCode,

            consentVersion:
                APPLICATION_ATTENDANCE_CONSENT_VERSION

        };

        tx.update(latest.sessionRef, {

            records: latest.session.records

        });
    });
}


// Endpoint 1: Check facial registration status
faceRoutes.get(

    "/api/face/status",

    requireStudent,

    async (req, res) => {

        const status =
            await repository.getFaceProfileStatus(req.uid);


        return res.json({

            ok: true,

            registered: status.registered,

            applicationRegistered:

                status.registered &&

                status.consentVersion ===
                    APPLICATION_ENROLLMENT_CONSENT_VERSION,

            enrollmentEnabled:
                isApplicationEnrollmentEnabled(),

            enrollmentConsentVersion:
                APPLICATION_ENROLLMENT_CONSENT_VERSION

        });

    }

);


faceRoutes.post(
    "/api/face/register",
    requireStudent,
    requireDevelopmentFaceTesting,
    requireLegacyImageTesting,

    (req, res, next) => {

        // Allow registration testing only when enabled
        requireValue(
            process.env.FACE_REGISTRATION_TEST_MODE
                === "true",
            "Facial registration is not enabled.",
            403
        );


        const writeTest = req.query.mode === "write-test";

        // Restrict all registration testing
        // to the authorized test account
        const allowedUid =
            process.env.FACE_REGISTRATION_TEST_UID;

        requireValue(
            allowedUid && req.uid === allowedUid,
            writeTest
                ? "This account is not authorized for storage testing."
                : "This account is not authorized for extraction testing.",
            403
        );


        // Restrict database write testing
        if (writeTest) {

            requireValue(
                process.env.FACE_REGISTRATION_WRITE_TEST_MODE
                    === "true",
                "Facial profile storage testing is disabled.",
                403
            );

        }


        // Validate the appropriate consent version
        const expectedConsentVersion = writeTest
            ? STORAGE_TEST_CONSENT_VERSION
            : TEST_CONSENT_VERSION;


        requireValue(
            req.query.consentVersion === expectedConsentVersion,
            "Facial data consent is required.",
            400
        );


        // Only accept JPEG images
        requireValue(
            req.is("image/jpeg"),
            "Only JPEG images are supported.",
            415
        );

        next();
    },

    faceRateLimiter,

    imageParser,

    async (req, res) => {

        // Validate authenticated student ID
        const studentId = req.uid;

        requireValue(
            typeof studentId === "string" &&
                studentId.length > 0,
            "Invalid student identity.",
            401
        );


        // Validate image content
        const imageBuffer = req.body;

        requireValue(
            Buffer.isBuffer(imageBuffer) &&
                imageBuffer.length >= 3,
            "Facial image is required.",
            400
        );


        // Preliminary JPEG signature check
        requireValue(
            imageBuffer[0] === 0xFF &&
            imageBuffer[1] === 0xD8 &&
            imageBuffer[2] === 0xFF,
            "Invalid JPEG image.",
            400
        );


        // Prevent duplicate registration
        const registered =
            await repository.hasFaceProfile(studentId);

        requireValue(
            !registered,
            "Face is already registered.",
            409
        );


        
        // Extract facial embedding using the AI service
        let aiResult;

        try {

            aiResult = await extractEmbedding(imageBuffer);

        } catch (error) {

            // Handle rejected images from the AI service
            if (
                error.message ===
                "AI service request failed (400)."
            ) {

                return res.status(400).json({
                    error:
                        "Unable to extract facial embedding. " +
                        "Please provide a valid image " +
                        "containing exactly one face."
                });
            }

            // Handle other AI service errors
            return res.status(503).json({
                error: "Facial recognition service is unavailable."
            });
        }


        // Validate the generated embedding
        requireValue(
            aiResult.success === true &&
                Array.isArray(aiResult.embedding) &&
                aiResult.embedding.length === 512 &&
                aiResult.embedding.every(Number.isFinite),
            "Invalid facial embedding generated.",
            502
        );


        // Controlled facial profile storage test
        if (req.query.mode === "write-test") {

            try {

                await repository.saveFaceProfile(
                    studentId,
                    aiResult.embedding,
                    STORAGE_TEST_CONSENT_VERSION
                );

            } catch (error) {

                // Handle concurrent duplicate registration
                if (
                    error.code === 6 ||
                    error.code === "already-exists"
                ) {

                    return res.status(409).json({
                        error: "Face is already registered."
                    });
                }

                throw error;
            }


            return res.status(201).json({

                ok: true,

                testMode: true,

                registered: true,

                embeddingSize: aiResult.embedding.length,

                model: aiResult.model,

                message:
                    "Facial profile registered successfully."

            });
        }



        // Temporary test response
        // Do not store or expose the facial embedding
        res.json({
            ok: true,
            testMode: true,
            imageReceived: true,
            embeddingExtracted: true,
            embeddingSize: aiResult.embedding.length,
            model: aiResult.model,
            registered: false,
            message:
                "Facial embedding extracted successfully."
        });

    }
);

// Endpoint 3: Verify student's facial identity
faceRoutes.post(
    "/api/face/verify",
    requireStudent,
    requireDevelopmentFaceTesting,
    requireLegacyImageTesting,

    (req, res, next) => {

        // Allow verification only during controlled testing
        requireValue(
            process.env.FACE_VERIFICATION_TEST_MODE === "true",
            "Facial verification testing is disabled.",
            403
        );

        // Restrict verification to authorized test account
        const allowedUid =
            process.env.FACE_VERIFICATION_TEST_UID;

        requireValue(
            allowedUid && req.uid === allowedUid,
            "This account is not authorized for verification testing.",
            403
        );

        // Validate consent version
        requireValue(
            req.query.consentVersion ===
                VERIFICATION_TEST_CONSENT_VERSION,
            "Facial verification consent is required.",
            400
        );

        // Only accept JPEG images
        requireValue(
            req.is("image/jpeg"),
            "Only JPEG images are supported.",
            415
        );

        next();
    },

    faceRateLimiter,

    imageParser,

    async (req, res) => {

        const studentId = req.uid;

        // Validate authenticated student identity
        requireValue(
            typeof studentId === "string" &&
                studentId.length > 0,
            "Invalid student identity.",
            401
        );

        // Validate uploaded image
        const imageBuffer = req.body;

        requireValue(
            Buffer.isBuffer(imageBuffer) &&
                imageBuffer.length >= 3,
            "Facial image is required.",
            400
        );

        // Preliminary JPEG signature check
        requireValue(
            imageBuffer[0] === 0xFF &&
            imageBuffer[1] === 0xD8 &&
            imageBuffer[2] === 0xFF,
            "Invalid JPEG image.",
            400
        );

        // Retrieve registered facial profile from Firebase
        const profile =
            await repository.getFaceProfile(studentId);

        requireValue(
            profile !== null,
            "Facial profile is not registered.",
            404
        );

        // Compare captured face with registered embedding
        let aiResult;

        try {

            aiResult = await verifyFace(
                imageBuffer,
                profile.embedding
            );

        } catch (error) {

            if (
                error.message ===
                "AI service request failed (400)."
            ) {

                return res.status(400).json({
                    error:
                        "Unable to verify facial identity. " +
                        "Please provide a valid image containing exactly one face."
                });
            }

            return res.status(503).json({
                error:
                    "Facial recognition service is unavailable."
            });
        }

        // Validate AI verification response
        requireValue(
            aiResult.success === true &&
                typeof aiResult.matched === "boolean" &&
                Number.isFinite(aiResult.similarity) &&
                aiResult.similarity >= -1 &&
                aiResult.similarity <= 1 &&
                Number.isFinite(aiResult.threshold),
            "Invalid facial verification response.",
            502
        );

        // Return verification result
        res.json({
            ok: true,
            testMode: true,
            verified: aiResult.matched,
            similarity: aiResult.similarity,
            threshold: aiResult.threshold,

            message: aiResult.matched
                ? "Facial verification successful."
                : "Facial verification failed."
        });
    }
);

// Endpoint 4: Delete student's facial profile
faceRoutes.post(
    "/api/face/delete",

    requireStudent,

    requireDevelopmentFaceTesting,

    async (req, res) => {

        // Allow deletion only during controlled testing
        requireValue(
            process.env.FACE_DELETION_TEST_MODE === "true",
            "Facial profile deletion testing is disabled.",
            403
        );

        // Restrict deletion to authorized test account
        const allowedUid =
            process.env.FACE_DELETION_TEST_UID;

        requireValue(
            allowedUid && req.uid === allowedUid,
            "This account is not authorized for deletion testing.",
            403
        );

        // Validate request format
        requireValue(
            req.is("application/json"),
            "JSON request is required.",
            415
        );

        // Require explicit deletion confirmation
        requireValue(
            req.body?.confirm === true,
            "Facial profile deletion must be confirmed.",
            400
        );

        // Validate authenticated student identity
        const studentId = req.uid;

        requireValue(
            typeof studentId === "string" &&
                studentId.length > 0,
            "Invalid student identity.",
            401
        );

        // Delete only the authenticated student's facial profile
        await repository.deleteFaceProfile(studentId);

        // Return successful deletion result
        res.json({
            ok: true,
            testMode: true,
            registered: false,
            message: "Facial profile removed successfully."
        });

    }
);

// Endpoint 5: Generate server-side liveness challenge
faceRoutes.post(
    "/api/face/challenge",

    requireStudent,

    requireDevelopmentFaceTesting,

    (req, res, next) => {

        // Validate request format
        requireValue(
            req.is("application/json"),
            "JSON request is required.",
            415
        );


        const purpose = req.body?.purpose;


        // Validate challenge purpose
        requireValue(
            purpose === "registration" ||
                purpose === "verification",

            "Invalid facial challenge purpose.",

            400
        );


        // Determine appropriate test configuration
        const registration =
            purpose === "registration";


        const testEnabled = registration
            ? process.env.FACE_REGISTRATION_TEST_MODE
            : process.env.FACE_VERIFICATION_TEST_MODE;


        const allowedUid = registration
            ? process.env.FACE_REGISTRATION_TEST_UID
            : process.env.FACE_VERIFICATION_TEST_UID;


        requireValue(
            testEnabled === "true",
            "Facial testing is not enabled for this purpose.",
            403
        );


        requireValue(
            allowedUid && req.uid === allowedUid,
            "This account is not authorized for challenge testing.",
            403
        );


        next();
    },

    faceChallengeRateLimiter,

    (req, res) => {

        // Create challenge for authenticated student
        const challenge = createFaceChallenge(

            req.uid,

            req.body.purpose
        );


        // Prevent caching challenge responses
        res.set("Cache-Control", "no-store");


        res.status(201).json({

            ok: true,

            testMode: true,

            ...challenge
        });
    }
);

// Endpoint 6: Live facial registration
faceRoutes.post(

    "/api/face/live/register",

    requireStudent,

    requireDevelopmentFaceTesting,

    requireLiveFaceTesting,

    validateLiveFaceRequest("registration"),

    faceRateLimiter,

    videoParser,

    async (req, res) => {

        const studentId = req.uid;


        // Validate and consume registration challenge
        const challenge = prepareLiveChallenge(
            req,
            res,
            "registration"
        );


        if (!challenge) {

            return;
        }


        // Prevent duplicate registration
        const registered =
            await repository.hasFaceProfile(studentId);


        if (registered) {

            return res.status(409).json({

                error: "Face is already registered.",

                reasonCode: "ALREADY_REGISTERED"

            });
        }

        // Prevent duplicate video submission
        if (!validateLiveVideoReplay(req, res)) {

            return;
        }


        // Analyse video using server-generated challenge sequence
        let aiResult;


        try {

            aiResult = await extractLiveEmbedding(

                req.body,

                challenge.challenges

            );

        } catch (error) {

            return respondLiveServiceError(
                res,
                error
            );
        }


        // Reject failed liveness or identity consistency
        if (!aiResult.passed) {

            return respondLiveFailure(
                res,
                aiResult,
                "registration"
            );
        }


        // Controlled facial profile storage test
        if (req.query.mode === "write-test") {

            try {

                await repository.saveFaceProfile(

                    studentId,

                    aiResult.embedding,

                    LIVE_STORAGE_CONSENT_VERSION

                );

            } catch (error) {

                // Prevent concurrent duplicate registration
                if (
                    error.code === 6 ||
                    error.code === "already-exists"
                ) {

                    return res.status(409).json({

                        error: "Face is already registered.",

                        reasonCode: "ALREADY_REGISTERED"

                    });
                }

                throw error;
            }


            return res.status(201).json({

                ok: true,

                testMode: true,

                passed: true,

                registered: true,

                livenessPassed: true,

                identityConsistent: true,

                embeddingSize: aiResult.embeddingSize,

                model: aiResult.model,

                reasonCode: null,

                message:
                    "Live facial profile registered successfully."

            });
        }


        // Extraction-only testing
        // Do not store or return the facial embedding
        return res.json({

            ok: true,

            testMode: true,

            passed: true,

            registered: false,

            livenessPassed: true,

            identityConsistent: true,

            embeddingExtracted: true,

            embeddingSize: aiResult.embeddingSize,

            model: aiResult.model,

            reasonCode: null,

            message:
                "Live facial embedding extracted successfully."

        });

    }

);

// Endpoint 7: Live facial verification
faceRoutes.post(

    "/api/face/live/verify",

    requireStudent,

    requireDevelopmentFaceTesting,

    requireLiveFaceTesting,

    validateLiveFaceRequest("verification"),

    faceRateLimiter,

    videoParser,

    async (req, res) => {

        const studentId = req.uid;


        // Validate and consume verification challenge
        const challenge = prepareLiveChallenge(
            req,
            res,
            "verification"
        );


        if (!challenge) {

            return;
        }


        // Retrieve student's registered facial profile
        const profile =
            await repository.getFaceProfile(studentId);


        if (!profile) {

            return res.status(404).json({

                error: "Facial profile is not registered.",

                reasonCode: "FACE_NOT_REGISTERED"

            });
        }

        // Prevent duplicate video submission
        if (!validateLiveVideoReplay(req, res)) {

            return;
        }


        // Analyse the current liveness video
        let aiResult;


        try {

            aiResult = await extractLiveEmbedding(

                req.body,

                challenge.challenges

            );

        } catch (error) {

            return respondLiveServiceError(
                res,
                error
            );
        }


        // Reject unsuccessful liveness or identity validation
        if (!aiResult.passed) {

            return respondLiveFailure(
                res,
                aiResult,
                "verification"
            );
        }


        // Compare live and registered facial embeddings
        const comparison = compareFaceEmbeddings(

            profile.embedding,

            aiResult.embedding

        );


        // Return only the verification result
        return res.json({

            ok: true,

            testMode: true,

            passed: comparison.matched,

            verified: comparison.matched,

            livenessPassed: true,

            identityConsistent: true,

            similarity: comparison.similarity,

            threshold: comparison.threshold,

            reasonCode: comparison.reasonCode,

            message: comparison.matched

                ? "Live facial verification successful."

                : "Face does not match the registered profile."

        });

    }

);

// Endpoint 8: Generate application enrollment challenge
faceRoutes.post(

    "/api/face/enroll/challenge",

    requireStudent,

    requireApplicationEnrollment,

    faceChallengeRateLimiter,

    async (req, res) => {

        // Validate request format
        requireValue(

            req.is("application/json"),

            "JSON request is required.",

            415

        );


        // Prevent enrollment if a profile already exists
        const registered =
            await repository.hasFaceProfile(req.uid);


        requireValue(

            !registered,

            "Face is already registered.",

            409

        );


        // Generate an application enrollment challenge
        const challenge = createFaceChallenge(

            req.uid,

            "enrollment"

        );


        return res.status(201).json({

            ok: true,

            testMode: false,

            ...challenge

        });

    }

);

// Endpoint 9: Application facial enrollment
faceRoutes.post(

    "/api/face/enroll",

    requireStudent,

    requireApplicationEnrollment,

    (req, res, next) => {

        // Validate facial enrollment consent
        requireValue(

            req.query.consentVersion ===
                APPLICATION_ENROLLMENT_CONSENT_VERSION,

            "Facial enrollment consent is required.",

            400

        );


        // Accept only WebM video
        requireValue(

            req.is("video/webm"),

            "Only WebM videos are supported.",

            415

        );


        next();
    },

    faceRateLimiter,

    videoParser,

    async (req, res) => {

        const studentId = req.uid;


        // Validate and consume application enrollment challenge
        const challenge = prepareLiveChallenge(

            req,

            res,

            "enrollment"

        );


        if (!challenge) {

            return;
        }


        // Prevent duplicate facial registration
        const registered =
            await repository.hasFaceProfile(studentId);


        if (registered) {

            return res.status(409).json({

                error: "Face is already registered.",

                reasonCode: "ALREADY_REGISTERED"

            });
        }


        // Prevent video replay
        if (!validateLiveVideoReplay(req, res)) {

            return;
        }


        // Perform server-side liveness and identity validation
        let aiResult;


        try {

            aiResult = await extractLiveEmbedding(

                req.body,

                challenge.challenges

            );

        } catch (error) {

            return respondLiveServiceError(

                res,

                error

            );
        }


        // Reject unsuccessful validation
        if (!aiResult.passed) {

            return respondLiveFailure(

                res,

                aiResult,

                "registration",

                false

            );
        }


        // Recheck the student's account before storing facial data
        const latestProfile =
            await req.profileRef.get();


        requireValue(

            latestProfile.exists &&
            latestProfile.get("role") === "student" &&
            latestProfile.get("status") === "Active",

            "Student account is no longer active.",

            403

        );


        // Store validated facial profile
        try {

            await repository.saveFaceProfile(

                studentId,

                aiResult.embedding,

                APPLICATION_ENROLLMENT_CONSENT_VERSION

            );

        } catch (error) {

            if (
                error.code === 6 ||
                error.code === "already-exists"
            ) {

                return res.status(409).json({

                    error: "Face is already registered.",

                    reasonCode: "ALREADY_REGISTERED"

                });
            }

            throw error;
        }


        // Return result without exposing facial embedding
        return res.status(201).json({

            ok: true,

            testMode: false,

            passed: true,

            registered: true,

            livenessPassed: true,

            identityConsistent: true,

            embeddingSize: aiResult.embeddingSize,

            model: aiResult.model,

            reasonCode: null,

            message: "Facial profile registered successfully."

        });

    }

);

// Endpoint 10: Delete student's facial profile
faceRoutes.post(

    "/api/face/profile/delete",

    requireStudent,

    faceRateLimiter,

    async (req, res) => {

        // Validate request format
        requireValue(

            req.is("application/json"),

            "JSON request is required.",

            415

        );


        // Require explicit deletion confirmation
        requireValue(

            req.body?.confirm === true,

            "Facial profile deletion must be confirmed.",

            400

        );


        // Delete only the authenticated student's profile
        await repository.deleteFaceProfile(req.uid);


        return res.json({

            ok: true,

            testMode: false,

            registered: false,

            message: "Facial profile removed successfully."

        });

    }

);

// Endpoint 11: Generate facial attendance challenge
faceRoutes.post(

    "/api/face/attendance/challenge",

    requireStudent,

    requireApplicationFaceAttendance,

    faceChallengeRateLimiter,

    async (req, res) => {

        requireValue(
            req.is("application/json"),
            "JSON request is required.",
            415
        );

        const sessionId = validId(req.body?.sessionId);

        const attemptId = validId(req.body?.attemptId);

        // Validate attendance context
        const context = await db.runTransaction(
            tx => loadFaceAttendanceContext(
                tx,
                req,
                sessionId,
                attemptId
            )
        );

        // Ensure enough time remains to start the challenge
        requireValue(
            context.attempt.expiresAt - seconds() >= 30,
            "Attendance attempt is expiring. Please try again.",
            409
        );

        const purpose =
            getFaceAttendanceChallengePurpose(context);

        const challenge = createFaceChallenge(
            req.uid,
            purpose
        );

        return res.status(201).json({

            ok: true,

            testMode: false,

            ...challenge,

            purpose: "attendance",

            sessionId,

            attemptId,

            expiresAt: Math.min(
                challenge.expiresAt,
                Math.floor(context.attempt.expiresAt * 1000)
            )

        });
    }
);

// Endpoint 12: Verify face and record attendance
faceRoutes.post(

    "/api/face/attendance/verify",

    requireStudent,

    requireApplicationFaceAttendance,

    (req, res, next) => {

        requireValue(
            req.query.consentVersion ===
                APPLICATION_ATTENDANCE_CONSENT_VERSION,
            "Facial attendance consent is required.",
            400
        );

        requireValue(
            req.is("video/webm"),
            "Only WebM videos are supported.",
            415
        );

        next();
    },

    faceRateLimiter,

    videoParser,

    async (req, res) => {

        const sessionId = validId(req.query.sessionId);

        const attemptId = validId(req.query.attemptId);

        // Validate preliminary attendance attempt
        const context = await db.runTransaction(
            tx => loadFaceAttendanceContext(
                tx,
                req,
                sessionId,
                attemptId
            )
        );

        const purpose =
            getFaceAttendanceChallengePurpose(context);

        // Validate and consume the liveness challenge
        const challenge = prepareLiveChallenge(
            req,
            res,
            purpose
        );

        if (!challenge) {

            return;
        }

        // Prevent replayed liveness videos
        if (!validateLiveVideoReplay(req, res)) {

            return;
        }

        // Retrieve and validate the registered facial embedding
        const profile = repository.readFaceProfileDocument(
            context.faceDoc
        );

        // Perform backend liveness analysis
        let aiResult;

        try {

            aiResult = await extractLiveEmbedding(
                req.body,
                challenge.challenges
            );

        } catch (error) {

            return respondLiveServiceError(res, error);
        }

        // Reject unsuccessful liveness validation
        if (!aiResult.passed) {

            await recordFailedFaceAttendance(
                req,
                sessionId,
                attemptId,
                context,
                aiResult.reasonCode === "IDENTITY_INCONSISTENT"
                    ? "IDENTITY_INCONSISTENT"
                    : "LIVENESS_FAILED"
            );

            return respondLiveFailure(
                res,
                aiResult,
                "verification",
                false
            );
        }

        // Compare live and registered facial embeddings
        const comparison = compareFaceEmbeddings(
            profile.embedding,
            aiResult.embedding
        );

        // Do not record attendance when identity does not match
        if (!comparison.matched) {
            await recordFailedFaceAttendance(
                req,
                sessionId,
                attemptId,
                context,
                "FACE_MISMATCH"
            );

            return res.json({

                ok: true,

                testMode: false,

                passed: false,

                verified: false,

                attendanceRecorded: false,

                livenessPassed: true,

                identityConsistent: true,

                reasonCode: comparison.reasonCode,

                message:
                    "Face does not match the registered profile."

            });
        }

        // Revalidate and record attendance atomically
        await db.runTransaction(async tx => {

            const latest = await loadFaceAttendanceContext(
                tx,
                req,
                sessionId,
                attemptId
            );

            // Reject deleted or replaced facial profiles
            requireValue(
                latest.faceDoc.updateTime.isEqual(
                    context.faceDoc.updateTime
                ),
                "Facial profile has changed. Please try again.",
                409
            );

            const now = seconds();

            // Update attendance record
            latest.record.status = "Present";

            latest.record.reason = "";

            latest.record.review_note = "";

            latest.record.updated = now;

            // Store verification outcome without biometric data
            latest.record.faceVerification = {

                status: "Verified",

                verifiedAt: now,

                consentVersion:
                    APPLICATION_ATTENDANCE_CONSENT_VERSION

            };

            // Save the attendance record
            tx.update(latest.sessionRef, {

                records: latest.session.records

            });

            // Consume preliminary attendance attempt
            tx.delete(latest.attemptRef);

            // Record attendance action
            tx.set(col("audit").doc(), {

                actor: req.uid,

                action: "face-checkin",

                target: sessionId,

                created: now

            });
        });

        return res.json({

            ok: true,

            testMode: false,

            passed: true,

            verified: true,

            attendanceRecorded: true,

            livenessPassed: true,

            identityConsistent: true,

            reasonCode: null,

            message:
                "Facial verification successful. Attendance recorded."

        });
    }
);