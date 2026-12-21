
import express, { Router } from "express";

import {
    db
} from "../User and System Management/firebase.js";

import {
    requireValue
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
    createFaceChallenge
} from "./faceChallenge.js";


// Initialize router and repository
export const faceRoutes = Router();

const repository = createFaceRepository(db);

const TEST_CONSENT_VERSION = "test-v1";

const STORAGE_TEST_CONSENT_VERSION = "test-storage-v1";

const VERIFICATION_TEST_CONSENT_VERSION = "test-verify-v1";

const imageParser = express.raw({
    type: "image/jpeg",
    limit: "5mb"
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
        process.env.FACE_DEVELOPMENT_TEST_MODE === "true",

        "Facial recognition development testing is disabled.",

        403
    );

    next();
}


// Endpoint 1: Check facial registration status
faceRoutes.get(
    "/api/face/status",
    requireStudent,
    async (req, res) => {

        const registered =
            await repository.hasFaceProfile(req.uid);

        res.json({
            ok: true,
            registered: registered
        });
    }
);


faceRoutes.post(
    "/api/face/register",

    requireStudent,

    requireDevelopmentFaceTesting,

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
