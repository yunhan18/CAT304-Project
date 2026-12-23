const EMBEDDING_SIZE = 512;

const NORMALIZATION_TOLERANCE = 0.01;

const FACE_MATCH_THRESHOLD = 0.50;


// Validate a normalized facial embedding
export function assertNormalizedEmbedding(embedding) {

    if (
        !Array.isArray(embedding) ||
        embedding.length !== EMBEDDING_SIZE ||
        !embedding.every(Number.isFinite)
    ) {

        throw new Error("Invalid facial embedding.");
    }


    const norm = Math.hypot(...embedding);


    if (
        !Number.isFinite(norm) ||
        Math.abs(norm - 1) > NORMALIZATION_TOLERANCE
    ) {

        throw new Error(
            "Facial embedding is not normalized."
        );
    }


    return norm;
}


// Compare two facial embeddings using cosine similarity
export function compareFaceEmbeddings(
    registeredEmbedding,
    liveEmbedding
) {

    const registeredNorm =
        assertNormalizedEmbedding(registeredEmbedding);

    const liveNorm =
        assertNormalizedEmbedding(liveEmbedding);


    let dotProduct = 0;


    for (let i = 0; i < EMBEDDING_SIZE; i++) {

        dotProduct +=
            registeredEmbedding[i] * liveEmbedding[i];
    }


    const rawSimilarity =
        dotProduct / (registeredNorm * liveNorm);


    const similarity = Math.max(
        -1,
        Math.min(1, rawSimilarity)
    );


    const matched =
        similarity >= FACE_MATCH_THRESHOLD;


    return {

        matched,

        similarity: Number(similarity.toFixed(4)),

        threshold: FACE_MATCH_THRESHOLD,

        reasonCode: matched
            ? null
            : "FACE_MISMATCH"

    };
}