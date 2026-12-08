
import assert from "node:assert/strict";

import {
    createFaceRepository
} from "../src/AI Facial Recognition Attendance/faceRepository.js";


// Mock database for local testing
const documents = new Map();

const mockDb = {

    collection(collectionName) {

        assert.equal(
            collectionName,
            "uniattendFaceProfiles"
        );

        return {

            doc(studentId) {

                return {

                    async create(data) {

                        if (documents.has(studentId)) {
                            throw new Error(
                                "Facial profile already exists."
                            );
                        }

                        documents.set(studentId, data);
                    },

                    async get() {

                        return {
                            exists: documents.has(studentId),

                            data: () =>
                                documents.get(studentId)
                        };
                    },

                    async delete() {

                        documents.delete(studentId);
                    }
                };
            }
        };
    }
};


async function main() {

    const repository = createFaceRepository(mockDb);

    const studentId = "TEST_STUDENT_001";

    // Synthetic normalized embedding
    // This is not real biometric data
    const embedding = Array(512).fill(
        1 / Math.sqrt(512)
    );


    // Test 1: Check unregistered profile
    console.log("\n--- Test 1: Unregistered Profile ---");

    assert.equal(
        await repository.hasFaceProfile(studentId),
        false
    );

    console.log("PASSED");


    // Test 2: Save facial profile
    console.log("\n--- Test 2: Save Facial Profile ---");

    const result = await repository.saveFaceProfile(
        studentId,
        embedding,
        "1.0"
    );

    assert.equal(result.success, true);

    console.log("PASSED");


    // Test 3: Retrieve facial profile
    console.log("\n--- Test 3: Retrieve Facial Profile ---");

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
    console.log("\n--- Test 4: Check Registered Profile ---");

    assert.equal(
        await repository.hasFaceProfile(studentId),
        true
    );

    console.log("PASSED");


    // Test 5: Reject duplicate registration
    console.log("\n--- Test 5: Duplicate Registration ---");

    await assert.rejects(
        repository.saveFaceProfile(
            studentId,
            embedding,
            "1.0"
        )
    );

    console.log("PASSED");


    // Test 6: Reject invalid embedding
    console.log("\n--- Test 6: Invalid Embedding ---");

    await assert.rejects(
        repository.saveFaceProfile(
            "TEST_STUDENT_002",
            [0.1, 0.2, 0.3],
            "1.0"
        )
    );

    console.log("PASSED");


    // Test 7: Delete facial profile
    console.log("\n--- Test 7: Delete Facial Profile ---");

    await repository.deleteFaceProfile(studentId);

    assert.equal(
        await repository.hasFaceProfile(studentId),
        false
    );

    assert.equal(
        await repository.getFaceProfile(studentId),
        null
    );

    console.log("PASSED");


    console.log("\n--- Repository Test Summary ---");
    console.log("All 7 tests PASSED.");
}


main().catch(error => {

    console.error("Test failed:", error.message);

    process.exitCode = 1;
});
