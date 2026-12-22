import { randomUUID, randomInt } from "node:crypto";


// Challenge configuration
const CHALLENGE_TTL_MS = 90 * 1000;

const LIVENESS_DURATION_SECONDS = 30;


// Store active challenges temporarily
const activeChallenges = new Map();


// Generate randomized challenge sequence
function generateChallengeSequence() {

    const challenges = [
        "blink",
        "left",
        "right"
    ];

    // Fisher-Yates shuffle
    for (let i = challenges.length - 1; i > 0; i--) {

        const j = randomInt(i + 1);

        [challenges[i], challenges[j]] =
            [challenges[j], challenges[i]];
    }

    return challenges;
}


// Remove expired challenges
function removeExpiredChallenges(now) {

    for (const [key, challenge] of activeChallenges) {

        if (now >= challenge.expiresAt) {

            activeChallenges.delete(key);
        }
    }
}


// Create a new liveness challenge
export function createFaceChallenge(studentId, purpose) {

    const now = Date.now();

    removeExpiredChallenges(now);


    const key = JSON.stringify([
        studentId,
        purpose
    ]);


    const challenge = {

        challengeId: randomUUID(),

        studentId: studentId,

        purpose: purpose,

        challenges: generateChallengeSequence(),

        issuedAt: now,

        expiresAt: now + CHALLENGE_TTL_MS
    };


    // Replace any previous challenge
    // for the same student and purpose
    activeChallenges.set(key, challenge);


    // Return only information needed by frontend
    return {

        challengeId: challenge.challengeId,

        purpose: challenge.purpose,

        challenges: [...challenge.challenges],

        issuedAt: challenge.issuedAt,

        expiresAt: challenge.expiresAt,

        durationSeconds: LIVENESS_DURATION_SECONDS
    };
}

// Retrieve and validate an active challenge
export function getActiveFaceChallenge(
    studentId,
    purpose,
    challengeId
) {

    // Validate challenge ID
    if (
        typeof challengeId !== "string" ||
        challengeId.length === 0
    ) {

        return null;
    }


    // Retrieve challenge using student and purpose
    const key = JSON.stringify([
        studentId,
        purpose
    ]);


    const challenge = activeChallenges.get(key);


    // Reject missing challenge
    if (!challenge) {

        return null;
    }


    // Reject expired challenge
    if (Date.now() >= challenge.expiresAt) {

        activeChallenges.delete(key);

        return null;
    }


    // Reject incorrect challenge ID
    if (challenge.challengeId !== challengeId) {

        return null;
    }


    // Return a copy of the valid challenge
    return {
        ...challenge,
        challenges: [...challenge.challenges]
    };
}

// Consume a challenge so it cannot be reused
export function consumeFaceChallenge(
    studentId,
    purpose,
    challengeId
) {

    // Validate the challenge first
    const challenge = getActiveFaceChallenge(
        studentId,
        purpose,
        challengeId
    );


    if (!challenge) {

        return null;
    }


    const key = JSON.stringify([
        studentId,
        purpose
    ]);


    // Remove challenge from active challenge storage
    activeChallenges.delete(key);


    return challenge;
}