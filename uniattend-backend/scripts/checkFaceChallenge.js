import assert from "node:assert/strict";

import {
    createFaceChallenge,
    getActiveFaceChallenge,
    consumeFaceChallenge
} from "../src/AI Facial Recognition Attendance/faceChallenge.js";


const studentId = "TEST_STUDENT_001";

const purpose = "verification";


async function main() {

    console.log("\n--- Face Challenge Testing ---");


    // Test 1: Create challenge
    const challenge = createFaceChallenge(
        studentId,
        purpose
    );

    assert.ok(challenge.challengeId);

    console.log("Test 1: Create challenge - PASSED");


    // Test 2: Retrieve valid challenge
    const retrieved = getActiveFaceChallenge(
        studentId,
        purpose,
        challenge.challengeId
    );

    assert.ok(retrieved);

    assert.equal(
        retrieved.challengeId,
        challenge.challengeId
    );

    console.log("Test 2: Retrieve challenge - PASSED");


    // Test 3: Reject incorrect student
    assert.equal(

        getActiveFaceChallenge(
            "OTHER_STUDENT",
            purpose,
            challenge.challengeId
        ),

        null
    );

    console.log("Test 3: Incorrect student - PASSED");


    // Test 4: Reject incorrect purpose
    assert.equal(

        getActiveFaceChallenge(
            studentId,
            "registration",
            challenge.challengeId
        ),

        null
    );

    console.log("Test 4: Incorrect purpose - PASSED");


    // Test 5: Reject incorrect challenge ID
    assert.equal(

        getActiveFaceChallenge(
            studentId,
            purpose,
            "invalid-challenge-id"
        ),

        null
    );

    console.log("Test 5: Incorrect challenge ID - PASSED");


    // Test 6: Replacing challenge invalidates previous one
    const replacement = createFaceChallenge(
        studentId,
        purpose
    );

    assert.equal(

        getActiveFaceChallenge(
            studentId,
            purpose,
            challenge.challengeId
        ),

        null
    );

    console.log("Test 6: Replace challenge - PASSED");


    // Test 7: Consume valid challenge
    const consumed = consumeFaceChallenge(
        studentId,
        purpose,
        replacement.challengeId
    );

    assert.ok(consumed);

    console.log("Test 7: Consume challenge - PASSED");


    // Test 8: Reject challenge reuse
    assert.equal(

        consumeFaceChallenge(
            studentId,
            purpose,
            replacement.challengeId
        ),

        null
    );

    console.log("Test 8: Reject challenge reuse - PASSED");


    // Test 9: Reject expired challenge
    // Simulate expiry without waiting 90 seconds
    const originalDateNow = Date.now;

    let simulatedTime = originalDateNow();


    try {

        Date.now = () => simulatedTime;


        const expiringChallenge = createFaceChallenge(
            studentId,
            purpose
        );


        // Advance simulated time by 90 seconds
        simulatedTime += 90 * 1000;


        assert.equal(

            getActiveFaceChallenge(
                studentId,
                purpose,
                expiringChallenge.challengeId
            ),

            null
        );

        console.log("Test 9: Challenge expiry - PASSED");

    } finally {

        Date.now = originalDateNow;
    }


    console.log("\n--- Challenge Test Summary ---");

    console.log("All 9 tests PASSED.");
}


main().catch(error => {

    console.error("Test failed:", error.message);

    process.exitCode = 1;
});