
const CLOSE_THRESHOLD = 0.55;
const OPEN_THRESHOLD = 0.30;
const REQUIRED_BLINKS = 2;
const MAX_CLOSED_DURATION = 1200;


export function createBlinkDetector() {

    let blinkCount = 0;
    let eyeState = "waiting";
    let closedAt = null;


    // Reset blink detection
    function reset() {

        blinkCount = 0;
        eyeState = "waiting";
        closedAt = null;
    }


    // Analyse eye movement
    function update(result, timestamp) {

        const faces = result.faceLandmarks || [];

        // Only allow one detected face
        if (faces.length !== 1) {

            reset();

            return getStatus();
        }


        // Retrieve facial expression scores
        const categories =
            result.faceBlendshapes?.[0]?.categories || [];


        const leftEye = categories.find(
            item => item.categoryName === "eyeBlinkLeft"
        )?.score;


        const rightEye = categories.find(
            item => item.categoryName === "eyeBlinkRight"
        )?.score;


        // Reject missing or invalid scores
        if (
            !Number.isFinite(leftEye) ||
            !Number.isFinite(rightEye)
        ) {

            reset();

            return getStatus();
        }


        // Stop counting after completing the challenge
        if (blinkCount >= REQUIRED_BLINKS) {

            return getStatus(leftEye, rightEye);
        }


        // Determine whether both eyes are closed
        const eyesClosed =
            leftEye >= CLOSE_THRESHOLD &&
            rightEye >= CLOSE_THRESHOLD;


        // Determine whether both eyes are open
        const eyesOpen =
            leftEye <= OPEN_THRESHOLD &&
            rightEye <= OPEN_THRESHOLD;


        // Wait until both eyes are initially open
        if (eyeState === "waiting" && eyesOpen) {

            eyeState = "open";
        }


        // Detect closing of both eyes
        else if (eyeState === "open" && eyesClosed) {

            eyeState = "closed";
            closedAt = timestamp;
        }


        // Count a blink when both eyes reopen
        else if (eyeState === "closed" && eyesOpen) {

            const duration = timestamp - closedAt;

            if (
                duration > 0 &&
                duration <= MAX_CLOSED_DURATION
            ) {

                blinkCount++;
            }

            eyeState = "open";
            closedAt = null;
        }


        return getStatus(leftEye, rightEye);
    }


    // Return current blink detection information
    function getStatus(leftEye = null, rightEye = null) {

        return {
            blinkCount: blinkCount,
            requiredBlinks: REQUIRED_BLINKS,
            eyeState: eyeState,
            leftEyeScore: leftEye,
            rightEyeScore: rightEye,
            completed: blinkCount >= REQUIRED_BLINKS
        };
    }


    return {
        update,
        reset,
        getStatus
    };
}
