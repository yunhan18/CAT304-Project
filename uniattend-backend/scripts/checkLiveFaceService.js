import assert from "node:assert/strict";

import { readFile } from "node:fs/promises";

import {
    assertNormalizedEmbedding,
    compareFaceEmbeddings
} from "../src/AI Facial Recognition Attendance/faceIdentity.js";

import {
    extractLiveEmbedding
} from "../src/AI Facial Recognition Attendance/faceLiveService.js";


// Test cosine similarity using synthetic embeddings
function testFaceIdentity() {

    const registeredEmbedding = Array(512).fill(0);

    registeredEmbedding[0] = 1;


    const sameEmbedding = [...registeredEmbedding];


    const differentEmbedding = Array(512).fill(0);

    differentEmbedding[1] = 1;


    // Test 1: Identical embeddings
    const sameResult = compareFaceEmbeddings(
        registeredEmbedding,
        sameEmbedding
    );

    assert.equal(sameResult.matched, true);

    assert.equal(sameResult.similarity, 1);

    console.log("Test 1: Identical embeddings PASSED");


    // Test 2: Different embeddings
    const differentResult = compareFaceEmbeddings(
        registeredEmbedding,
        differentEmbedding
    );

    assert.equal(differentResult.matched, false);

    assert.equal(differentResult.similarity, 0);

    assert.equal(
        differentResult.reasonCode,
        "FACE_MISMATCH"
    );

    console.log("Test 2: Different embeddings PASSED");


    // Test 3: Similarity below threshold
    const belowThreshold = Array(512).fill(0);

    belowThreshold[0] = 0.49;

    belowThreshold[1] = Math.sqrt(1 - 0.49 ** 2);

    assert.equal(
        compareFaceEmbeddings(
            registeredEmbedding,
            belowThreshold
        ).matched,
        false
    );

    console.log("Test 3: Below threshold PASSED");


    // Test 4: Similarity above threshold
    const aboveThreshold = Array(512).fill(0);

    aboveThreshold[0] = 0.51;

    aboveThreshold[1] = Math.sqrt(1 - 0.51 ** 2);

    assert.equal(
        compareFaceEmbeddings(
            registeredEmbedding,
            aboveThreshold
        ).matched,
        true
    );

    console.log("Test 4: Above threshold PASSED");


    // Test 5: Incorrect embedding size
    assert.throws(() => {

        assertNormalizedEmbedding([1, 2, 3]);

    });

    console.log("Test 5: Incorrect embedding size PASSED");


    // Test 6: Zero embedding
    assert.throws(() => {

        assertNormalizedEmbedding(
            Array(512).fill(0)
        );

    });

    console.log("Test 6: Zero embedding PASSED");


    // Test 7: Invalid numerical value
    const invalidEmbedding = [...registeredEmbedding];

    invalidEmbedding[0] = NaN;

    assert.throws(() => {

        assertNormalizedEmbedding(invalidEmbedding);

    });

    console.log("Test 7: Invalid numerical value PASSED");
}


// Test communication with FastAPI
async function testLiveFaceService() {

    const validVideoPath = process.argv[2];

    const noFaceVideoPath = process.argv[3];


    assert.ok(
        validVideoPath && noFaceVideoPath,
        "Provide the valid and no-face video paths."
    );


    const validVideo = await readFile(validVideoPath);

    const noFaceVideo = await readFile(noFaceVideoPath);


    // Use the actual challenge order in your valid video
    const expectedSteps = [
        "left",
        "blink",
        "right"
    ];


    // Test 8: Successful liveness and embedding extraction
    const validResult = await extractLiveEmbedding(
        validVideo,
        expectedSteps
    );


    assert.equal(validResult.passed, true);

    assert.equal(validResult.livenessPassed, true);

    assert.equal(validResult.identityConsistent, true);

    assert.equal(validResult.embeddingSize, 512);

    assert.equal(validResult.model, "buffalo_l");


    console.log("Test 8: Valid liveness video PASSED");

    console.log("Embedding size:", validResult.embeddingSize);

    console.log("Model:", validResult.model);


    // Test 9: Incorrect challenge sequence
    const wrongSequence = await extractLiveEmbedding(
        validVideo,
        ["right", "blink", "left"]
    );


    assert.equal(wrongSequence.passed, false);

    assert.equal(
        wrongSequence.reasonCode,
        "LIVENESS_FAILED"
    );

    assert.equal(
        Object.hasOwn(wrongSequence, "embedding"),
        false
    );


    console.log("Test 9: Incorrect sequence PASSED");


    // Test 10: Video without a face
    const noFaceResult = await extractLiveEmbedding(
        noFaceVideo,
        expectedSteps
    );


    assert.equal(noFaceResult.passed, false);

    assert.equal(
        noFaceResult.reasonCode,
        "LIVENESS_FAILED"
    );

    assert.equal(
        Object.hasOwn(noFaceResult, "embedding"),
        false
    );


    console.log("Test 10: No-face video PASSED");


    // Test 11: Invalid video data
    await assert.rejects(

        extractLiveEmbedding(
            Buffer.from("invalid-video"),
            expectedSteps
        ),

        error => error.code === "INVALID_VIDEO"

    );


    console.log("Test 11: Invalid video PASSED");


    // Test 12: Invalid challenge configuration
    await assert.rejects(

        extractLiveEmbedding(
            validVideo,
            ["left", "left", "right"]
        ),

        error => error.code === "INVALID_CHALLENGE"

    );


    console.log("Test 12: Invalid challenge configuration PASSED");
}


async function main() {

    console.log("\n--- Facial Identity Tests ---\n");

    testFaceIdentity();


    console.log("\n--- Live Face Service Tests ---\n");

    await testLiveFaceService();


    console.log("\nAll 12 backend tests PASSED.");
}


main().catch(error => {

    console.error(
        "Test failed:",
        error.code || "",
        error.message
    );

    process.exitCode = 1;

});