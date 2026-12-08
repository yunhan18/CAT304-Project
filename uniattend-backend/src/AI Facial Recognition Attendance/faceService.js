
const AI_SERVICE_URL =
    process.env.AI_SERVICE_URL || "http://127.0.0.1:8002";

const AI_SERVICE_KEY = process.env.AI_SERVICE_KEY;

// Send a request to the Python AI service
async function sendRequest(endpoint, formData) {

    if (!AI_SERVICE_KEY) {
        throw new Error("AI_SERVICE_KEY is not configured.");
    }

    const response = await fetch(
        `${AI_SERVICE_URL}${endpoint}`,
        {
            method: "POST",

            headers: {
                "X-AI-Service-Key": AI_SERVICE_KEY
            },

            body: formData,

            signal: AbortSignal.timeout(60000)
        }
    );

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            `AI service request failed (${response.status}).`
        );
    }

    return result;
}


// Check whether FastAPI is running
export async function checkAIHealth() {

    const response = await fetch(
        `${AI_SERVICE_URL}/health`,
        {
            signal: AbortSignal.timeout(5000)
        }
    );

    if (!response.ok) {
        throw new Error("AI service is unavailable.");
    }

    return await response.json();
}


// Extract facial embedding from an image
export async function extractEmbedding(imageBuffer) {

    const formData = new FormData();

    formData.append(
        "file",
        new Blob(
            [imageBuffer],
            { type: "image/jpeg" }
        ),
        "face.jpg"
    );

    const result = await sendRequest(
        "/extract-embedding",
        formData
    );

    if (
        result.success !== true ||
        !Array.isArray(result.embedding) ||
        result.embedding.length !== 512 ||
        !result.embedding.every(Number.isFinite)
    ) {
        throw new Error("Invalid AI embedding response.");
    }

    return result;
}


// Compare captured face with registered embedding
export async function verifyFace(
    imageBuffer,
    registeredEmbedding
) {

    const formData = new FormData();

    formData.append(
        "file",
        new Blob(
            [imageBuffer],
            { type: "image/jpeg" }
        ),
        "face.jpg"
    );

    formData.append(
        "registered_embedding",
        JSON.stringify(registeredEmbedding)
    );

    const result = await sendRequest(
        "/verify-face",
        formData
    );

    if (
        result.success !== true ||
        typeof result.matched !== "boolean" ||
        !Number.isFinite(result.similarity)
    ) {
        throw new Error("Invalid AI verification response.");
    }

    return result;
}
