
const TURN_THRESHOLD = 0.15;
const CENTER_THRESHOLD = 0.08;


export function detectHeadMovement(
    result,
    videoWidth,
    videoHeight
) {

    const faces = result.faceLandmarks || [];


    // Only allow one detected face
    if (faces.length !== 1) {

        return {
            direction: "unknown",
            headScore: null
        };
    }


    const landmarks = faces[0];


    // Retrieve selected facial landmarks
    const eye1 = landmarks[33];
    const eye2 = landmarks[263];
    const nose = landmarks[1];


    if (
        !eye1 || !eye2 || !nose ||
        !videoWidth || !videoHeight
    ) {

        return {
            direction: "unknown",
            headScore: null
        };
    }


    // Convert normalized coordinates to pixels
    const x1 = eye1.x * videoWidth;
    const y1 = eye1.y * videoHeight;

    const x2 = eye2.x * videoWidth;
    const y2 = eye2.y * videoHeight;

    const noseX = nose.x * videoWidth;
    const noseY = nose.y * videoHeight;


    // Calculate the midpoint between both eyes
    const centerX = (x1 + x2) / 2;
    const centerY = (y1 + y2) / 2;


    // Calculate the eye-to-eye vector
    const dx = x2 - x1;
    const dy = y2 - y1;


    const eyeDistanceSquared =
        dx * dx + dy * dy;


    // Prevent invalid calculations
    if (
        !Number.isFinite(eyeDistanceSquared) ||
        eyeDistanceSquared < 1
    ) {

        return {
            direction: "unknown",
            headScore: null
        };
    }


    // Calculate normalized nose displacement
    const headScore = (
        (noseX - centerX) * dx +
        (noseY - centerY) * dy
    ) / eyeDistanceSquared;


    if (!Number.isFinite(headScore)) {

        return {
            direction: "unknown",
            headScore: null
        };
    }


    let direction = "transitioning";


    // Determine head direction
    if (headScore >= TURN_THRESHOLD) {

        direction = "left";

    } else if (headScore <= -TURN_THRESHOLD) {

        direction = "right";

    } else if (
        Math.abs(headScore) <= CENTER_THRESHOLD
    ) {

        direction = "center";
    }


    return {
        direction: direction,
        headScore: headScore
    };
}
