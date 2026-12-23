import {
    assertNormalizedEmbedding
} from "./faceIdentity.js";


const AI_SERVICE_URL =
    process.env.AI_SERVICE_URL ||
    "http://127.0.0.1:8002";

const AI_SERVICE_KEY =
    process.env.AI_SERVICE_KEY;

const MAX_VIDEO_SIZE = 5 * 1024 * 1024;

const MODEL_NAME = "buffalo_l";

const ALLOWED_STEPS = [
    "left",
    "blink",
    "right"
];


// Structured AI service error
export class LiveFaceServiceError extends Error {

    constructor(code, message) {

        super(message);

        this.name = "LiveFaceServiceError";

        this.code = code;
    }
}


// Validate the recorded video
function validateVideo(videoBuffer) {

    if (
        !Buffer.isBuffer(videoBuffer) ||
        videoBuffer.length < 4
    ) {

        throw new LiveFaceServiceError(
            "INVALID_VIDEO",
            "Liveness video is required."
        );
    }


    if (videoBuffer.length > MAX_VIDEO_SIZE) {

        throw new LiveFaceServiceError(
            "INVALID_VIDEO",
            "Liveness video exceeds the 5 MB limit."
        );
    }


    // Preliminary WebM signature validation
    if (
        videoBuffer[0] !== 0x1A ||
        videoBuffer[1] !== 0x45 ||
        videoBuffer[2] !== 0xDF ||
        videoBuffer[3] !== 0xA3
    ) {

        throw new LiveFaceServiceError(
            "INVALID_VIDEO",
            "Invalid WebM video."
        );
    }
}


// Validate the expected liveness challenges
function validateSteps(expectedSteps) {

    if (
        !Array.isArray(expectedSteps) ||
        expectedSteps.length !== 3 ||
        !expectedSteps.every(
            step => ALLOWED_STEPS.includes(step)
        ) ||
        new Set(expectedSteps).size !== 3
    ) {

        throw new LiveFaceServiceError(
            "INVALID_CHALLENGE",
            "Invalid liveness challenge sequence."
        );
    }
}


// Extract facial embedding from a validated liveness video
export async function extractLiveEmbedding(
    videoBuffer,
    expectedSteps
) {

    validateVideo(videoBuffer);

    validateSteps(expectedSteps);


    if (!AI_SERVICE_KEY) {

        throw new LiveFaceServiceError(
            "AI_UNAVAILABLE",
            "AI service is not configured."
        );
    }


    let response;


    try {

        const url = new URL(
            `${AI_SERVICE_URL.replace(/\/+$/, "")}` +
            "/extract-live-embedding"
        );


        url.searchParams.set(
            "steps",
            expectedSteps.join(",")
        );


        response = await fetch(url, {

            method: "POST",

            headers: {
                "X-AI-Service-Key": AI_SERVICE_KEY,
                "Content-Type": "video/webm"
            },

            body: videoBuffer,

            signal: AbortSignal.timeout(90000),

            redirect: "error"

        });

    } catch {

        throw new LiveFaceServiceError(
            "AI_UNAVAILABLE",
            "Facial recognition service is unavailable."
        );
    }


    // Handle AI service errors
    if (!response.ok) {

        if (response.status === 429) {

            throw new LiveFaceServiceError(
                "AI_BUSY",
                "Facial recognition service is busy."
            );
        }


        if ([400, 413, 415].includes(response.status)) {

            throw new LiveFaceServiceError(
                "INVALID_VIDEO",
                "Unable to process the liveness video."
            );
        }


        throw new LiveFaceServiceError(
            "AI_UNAVAILABLE",
            "Facial recognition service is unavailable."
        );
    }


    // Parse the AI service response
    let result;


    try {

        result = await response.json();

    } catch {

        throw new LiveFaceServiceError(
            "AI_INVALID_RESPONSE",
            "Invalid response from facial recognition service."
        );
    }


    // Validate the response structure
    if (
        !result ||
        result.success !== true ||
        typeof result.passed !== "boolean" ||
        typeof result.liveness_passed !== "boolean"
    ) {

        throw new LiveFaceServiceError(
            "AI_INVALID_RESPONSE",
            "Invalid facial recognition result."
        );
    }


    // Handle unsuccessful liveness or identity validation
    if (result.passed === false) {

        // Failed results must not contain an embedding
        if (Object.hasOwn(result, "embedding")) {

            throw new LiveFaceServiceError(
                "AI_INVALID_RESPONSE",
                "Unexpected facial embedding."
            );
        }


        if (
            result.liveness_passed === false &&
            result.identity_consistent === null
        ) {

            return {

                passed: false,

                livenessPassed: false,

                identityConsistent: null,

                reasonCode: "LIVENESS_FAILED"

            };
        }


        if (
            result.liveness_passed === true &&
            result.identity_consistent === false
        ) {

            return {

                passed: false,

                livenessPassed: true,

                identityConsistent: false,

                reasonCode: "IDENTITY_INCONSISTENT"

            };
        }


        throw new LiveFaceServiceError(
            "AI_INVALID_RESPONSE",
            "Inconsistent facial recognition result."
        );
    }


    // Validate successful liveness and identity results
    if (
        result.liveness_passed !== true ||
        result.identity_consistent !== true ||
        result.completed_challenges !== 3 ||
        result.embedding_size !== 512 ||
        result.model !== MODEL_NAME
    ) {

        throw new LiveFaceServiceError(
            "AI_INVALID_RESPONSE",
            "Invalid live facial recognition result."
        );
    }


    // Validate the extracted facial embedding
    try {

        assertNormalizedEmbedding(result.embedding);

    } catch {

        throw new LiveFaceServiceError(
            "AI_INVALID_RESPONSE",
            "Invalid live facial embedding."
        );
    }


    // Return validated information for internal backend use
    return {

        passed: true,

        livenessPassed: true,

        identityConsistent: true,

        reasonCode: null,

        model: result.model,

        embeddingSize: result.embedding_size,

        embedding: result.embedding

    };
}