
import { createBlinkDetector } from "./BlinkDetection.js";


const TIME_LIMIT = 30000;
const CENTER_DURATION = 400;
const TURN_DURATION = 350;
const MAX_FRAME_GAP = 750;


// Generate a random challenge sequence
function generateChallenges() {

    const challenges = ["blink", "left", "right"];

    for (let i = challenges.length - 1; i > 0; i--) {

        const j = Math.floor(Math.random() * (i + 1));

        [challenges[i], challenges[j]] =
            [challenges[j], challenges[i]];
    }

    return challenges;
}


export function createLivenessDetector(serverChallenge = null) {

    const blinkDetector = createBlinkDetector();


    // Use the server sequence when supplied
    const serverChallenges = serverChallenge
        ? [...serverChallenge.challenges]
        : null;


    // Use the server-defined duration
    const timeLimitMs = serverChallenge
        ? serverChallenge.durationSeconds * 1000
        : TIME_LIMIT;

    let challenges = [];
    let currentIndex = 0;
    let phase = "waiting";

    let deadline = null;
    let heldSince = null;
    let lastTimestamp = null;
    let completedAt = null;


    // Return current liveness information
    function getStatus(timestamp = 0) {

        return {
            phase: phase,

            challenges: [...challenges],

            completedChallenges: currentIndex,

            totalChallenges: 3,

            currentChallenge:
                challenges[currentIndex] ?? null,

            blinkCount:
                blinkDetector.getStatus().blinkCount,

            remainingSeconds: deadline === null
                ? timeLimitMs / 1000
                : Math.max(
                    0,
                    Math.ceil(
                        (deadline - (completedAt ?? timestamp)) / 1000
                    )
                ),

            completed: phase === "completed"
        };
    }


    // Reset the entire liveness challenge
    function reset() {

        challenges = [];
        currentIndex = 0;
        phase = "waiting";

        deadline = null;
        heldSince = null;
        lastTimestamp = null;
        completedAt = null;

        blinkDetector.reset();

        return getStatus();
    }


    // Begin a new random sequence
    function start(timestamp) {

        // Follow the server sequence when available
        challenges = serverChallenges
            ? [...serverChallenges]
            : generateChallenges();

        currentIndex = 0;
        phase = "center";

        deadline = timestamp + timeLimitMs;
        heldSince = null;

        blinkDetector.reset();
    }


    // Check whether a position is maintained
    function isHeld(condition, timestamp, duration) {

        if (!condition) {

            heldSince = null;

            return false;
        }

        if (heldSince === null) {

            heldSince = timestamp;
        }

        return timestamp - heldSince >= duration;
    }


    // Move to the next challenge
    function completeChallenge() {

        currentIndex++;

        phase = "center";
        heldSince = null;

        blinkDetector.reset();
    }


    // Analyse the current camera frame
    function update(result, headStatus, timestamp) {

        const faces = result.faceLandmarks || [];


        // Reject missing or multiple faces
        if (
            faces.length !== 1 ||
            !headStatus ||
            headStatus.direction === "unknown"
        ) {

            return reset();
        }


        // Reset if video processing was interrupted
        if (
            lastTimestamp !== null &&
            timestamp - lastTimestamp > MAX_FRAME_GAP
        ) {

            reset();
        }

        lastTimestamp = timestamp;


        // Start when a valid face is detected
        if (phase === "waiting") {

            start(timestamp);
        }

        if (
            phase === "completed" ||
            phase === "expired"
        ) {

            return getStatus(timestamp);
        }


        // Check time limit
        if (timestamp >= deadline) {

            phase = "expired";

            return getStatus(timestamp);
        }

        // Require the student to face forward
        if (phase === "center") {

            const centered = isHeld(
                headStatus.direction === "center",
                timestamp,
                CENTER_DURATION
            );

            if (centered) {

                heldSince = null;

                if (currentIndex >= challenges.length) {

                    phase = "completed";
                    completedAt = timestamp;

                } else {

                    phase = "action";
                }
            }

            return getStatus(timestamp);
        }


        const challenge = challenges[currentIndex];


        // Blink challenge
        if (challenge === "blink") {

            if (headStatus.direction !== "center") {

                blinkDetector.reset();

                return getStatus(timestamp);
            }

            const blinkStatus = blinkDetector.update(
                result,
                timestamp
            );

            if (blinkStatus.completed) {

                completeChallenge();
            }
        }


        // Head movement challenge
        else if (
            challenge === "left" ||
            challenge === "right"
        ) {

            const correctDirection = isHeld(
                headStatus.direction === challenge,
                timestamp,
                TURN_DURATION
            );

            if (correctDirection) {

                completeChallenge();
            }
        }


        return getStatus(timestamp);
    }


    return {
        update,
        reset,
        getStatus
    };
}
