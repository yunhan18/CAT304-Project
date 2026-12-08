
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
    db,
    projectId
} from "../src/User and System Management/firebase.js";

import {
    createFaceRepository
} from "../src/AI Facial Recognition Attendance/faceRepository.js";


async function main() {

    const repository = createFaceRepository(db);

    // Generate a unique temporary test ID
    const studentId = `AI_TEST_${randomUUID()}`;

    // Synthetic embedding, not real biometric data
    const embedding = Array(512).fill(
        1 / Math.sqrt(512)
    );

    let created = false;

    console.log("\n--- Firebase Connection ---");
    console.log("Project:", projectId);
    console.log("Test ID:", studentId);

    try {

        // Test 1: Read from Firestore
        console.log("\n--- Test 1: Check Profile ---");

        assert.equal(
            await repository.hasFaceProfile(studentId),
            false
        );

        console.log("PASSED");

        // Only perform writes when explicitly requested
        if (!process.argv.includes("--write")) {
            console.log("\nRead-only connection test PASSED.");
            console.log("No database documents were modified.");
            return;
        }


        // Test 2: Save synthetic facial profile
        console.log("\n--- Test 2: Save Profile ---");

        const result = await repository.saveFaceProfile(
            studentId,
            embedding,
            "TEST_ONLY"
        );

        created = true;

        assert.equal(result.success, true);

        console.log("PASSED");


        // Test 3: Retrieve facial profile
        console.log("\n--- Test 3: Retrieve Profile ---");

        const profile = await repository.getFaceProfile(
            studentId
        );

        assert.equal(profile.embedding.length, 512);
        assert.equal(profile.model, "buffalo_l");
        assert.deepEqual(profile.embedding, embedding);

        console.log("Embedding size:", profile.embedding.length);
        console.log("Model:", profile.model);
        console.log("PASSED");


        // Test 4: Check registered profile
        console.log("\n--- Test 4: Registration Status ---");

        assert.equal(
            await repository.hasFaceProfile(studentId),
            true
        );

        console.log("PASSED");


        // Test 5: Prevent duplicate registration
        console.log("\n--- Test 5: Duplicate Registration ---");

        await assert.rejects(
            repository.saveFaceProfile(
                studentId,
                embedding,
                "TEST_ONLY"
            ),
            error =>
                error.code === 6 ||
                error.code === "already-exists"
        );

        console.log("PASSED");

    } finally {

        // Remove only the document created by this test
        if (created) {

            console.log("\n--- Test 6: Delete Test Profile ---");

            await repository.deleteFaceProfile(studentId);

            assert.equal(
                await repository.hasFaceProfile(studentId),
                false
            );

            console.log("PASSED");
            console.log("Temporary test document removed.");
        }
    }

    console.log("\n--- Firestore Test Summary ---");
    console.log("All 6 tests PASSED.");
}


main().catch(error => {

    console.error("Test failed:", error.message);

    process.exitCode = 1;
});
