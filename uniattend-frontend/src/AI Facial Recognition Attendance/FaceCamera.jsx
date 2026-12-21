
import { useEffect, useRef, useState } from "react";

import { createFaceLandmarker } from "./FaceLandmarker.js";

import { createLivenessDetector } from "./LivenessDetection.js";

import { detectHeadMovement } from "./HeadMovementDetection.js";

import {
    testFaceExtraction,
    testFaceStorage,
    testFaceVerification,
    requestFaceChallenge
} from "../User and System Management/api.js";

import "./FaceRecognition.css";


export default function FaceCamera({
    onClose,
    onRegistered,
    mode = "registration"
}) {

    const videoRef = useRef(null);
    const canvasRef = useRef(null);

    const [error, setError] = useState("");
    const [ready, setReady] = useState(false);

    const [modelReady, setModelReady] = useState(false);
    const [faceCount, setFaceCount] = useState(null);
    const [livenessStatus, setLivenessStatus] = useState(null);
    const [headStatus, setHeadStatus] = useState(null);
    const [capturedImage, setCapturedImage] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [extractionResult, setExtractionResult] = useState(null);
    const [storageConsentGiven, setStorageConsentGiven] = useState(false);
    const [challengeLoading, setChallengeLoading] =
        useState(false);

    const [challengeError, setChallengeError] =
        useState("");

    const isVerification = mode === "verification";

    const verificationTestEnabled =
        import.meta.env.DEV &&
        import.meta.env.VITE_FACE_VERIFICATION_TEST_MODE === "true";
        
    const storageTestEnabled =
        !isVerification &&
        import.meta.env.DEV &&
        import.meta.env.VITE_FACE_STORAGE_TEST_MODE === "true";

    const latestFrameRef = useRef(null);

    const livenessDetectorRef = useRef(null);

    const serverChallengeRef = useRef(null);

    const requestChallengeRef = useRef(null);

    // Initialize webcam and MediaPipe
    useEffect(() => {

        let stream = null;
        let landmarker = null;
        let animationId = null;

        let cancelled = false;
        let lastVideoTime = -1;
        let lastDetectionTime = -Infinity;
        let requestingChallenge = false;

        // Request a new liveness challenge from the backend
        async function loadServerChallenge() {

            if (cancelled || requestingChallenge) {
                return;
            }

            requestingChallenge = true;

            // Clear the previous challenge and captured image
            livenessDetectorRef.current = null;

            serverChallengeRef.current = null;

            latestFrameRef.current = null;

            setCapturedImage(null);

            setExtractionResult(null);

            setStorageConsentGiven(false);

            setLivenessStatus(null);

            setChallengeError("");

            setChallengeLoading(true);


            try {

                const requestStartedAt = performance.now();

                const challenge = await requestFaceChallenge(mode);


                if (cancelled) return;


                // Calculate a conservative local deadline
                const localExpiresAt =
                    requestStartedAt +
                    (challenge.expiresAt - challenge.issuedAt);


                if (performance.now() >= localExpiresAt) {

                    throw new Error(
                        "The server challenge has expired."
                    );
                }


                // Store the active challenge
                serverChallengeRef.current = {
                    ...challenge,
                    localExpiresAt: localExpiresAt
                };


                // Create detector using server-generated challenge
                const detector =
                    createLivenessDetector(challenge);


                livenessDetectorRef.current = detector;


                setLivenessStatus(
                    detector.getStatus(performance.now())
                );

            } catch (error) {

                if (!cancelled) {

                    setChallengeError(error.message);
                }

            } finally {

                requestingChallenge = false;

                if (!cancelled) {

                    setChallengeLoading(false);
                }
            }
        }

        requestChallengeRef.current = loadServerChallenge;

        // Draw facial landmarks on canvas
        function drawLandmarks(faces) {

            const video = videoRef.current;
            const canvas = canvasRef.current;

            if (!video || !canvas) return;

            const ctx = canvas.getContext("2d");

            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;

            ctx.clearRect(
                0,
                0,
                canvas.width,
                canvas.height
            );

            ctx.fillStyle = "#5eead4";

            for (const landmarks of faces) {

                for (const point of landmarks) {

                    ctx.beginPath();

                    ctx.arc(
                        point.x * canvas.width,
                        point.y * canvas.height,
                        1.5,
                        0,
                        2 * Math.PI
                    );

                    ctx.fill();
                }
            }
        }


        // Continuously analyse webcam frames
        function detectFrame(timestamp) {

            if (cancelled) return;

            const video = videoRef.current;

            try {

                if (
                    video &&
                    landmarker &&
                    video.readyState >= 2 &&
                    video.currentTime !== lastVideoTime &&
                    timestamp - lastDetectionTime >= 66
                ) {

                    lastVideoTime = video.currentTime;
                    lastDetectionTime = timestamp;

                    const result =
                        landmarker.detectForVideo(
                            video,
                            timestamp
                        );

                    const faces =
                        result.faceLandmarks || [];

                    setFaceCount(faces.length);

                    const headResult = detectHeadMovement(result,video.videoWidth,video.videoHeight);
                    setHeadStatus(headResult);
                    
                    const detector = livenessDetectorRef.current;

                    const serverChallenge = serverChallengeRef.current;


                    // Process liveness only when a server challenge exists
                    if (detector && serverChallenge) {

                        // Reject expired challenge locally
                        if (performance.now() >= serverChallenge.localExpiresAt) {

                            livenessDetectorRef.current = null;

                            serverChallengeRef.current = null;

                            latestFrameRef.current = null;

                            setCapturedImage(null);

                            setLivenessStatus(null);

                            setExtractionResult(null);

                            setStorageConsentGiven(false);

                            setChallengeError(
                                "Liveness challenge expired. Please restart."
                            );

                        } else {

                            const livenessResult = detector.update(
                                result,
                                headResult,
                                timestamp
                            );

                            setLivenessStatus(livenessResult);

                            latestFrameRef.current = {

                                faceCount: faces.length,

                                direction: headResult.direction,

                                completed: livenessResult.completed,

                                timestamp: timestamp
                            };

                            // Discard captured image if verification is lost
                            if (
                                !livenessResult.completed ||
                                faces.length !== 1
                            ) {

                                setCapturedImage(null);
                            }
                        }

                    } else {

                        latestFrameRef.current = null;
                    }
                }

                animationId =
                    requestAnimationFrame(detectFrame);

            } catch (error) {

                setError("Facial landmark detection failed.");

                releaseResources();
            }
        }


        // Release webcam and AI resources
        function releaseResources() {

            if (animationId !== null) {
                cancelAnimationFrame(animationId);
                animationId = null;
            }

            if (stream) {
                stream.getTracks().forEach(
                    track => track.stop()
                );
                stream = null;
            }

            if (landmarker) {
                landmarker.close();
                landmarker = null;
            }
        }


        // Start the camera and load AI model
        async function initialize() {

            try {

                if (!navigator.mediaDevices?.getUserMedia) {

                    throw new Error(
                        "Camera access is unavailable."
                    );
                }

                stream =
                    await navigator.mediaDevices.getUserMedia({
                        video: {
                            facingMode: "user",

                            width: { ideal: 640 },

                            height: { ideal: 480 }
                        },

                        audio: false
                    });

                if (cancelled) {
                    releaseResources();
                    return;
                }

                if (videoRef.current) {

                    videoRef.current.srcObject = stream;
                }


                // Load MediaPipe model
                landmarker =
                    await createFaceLandmarker();

                if (cancelled) {
                    releaseResources();
                    return;
                }

                setModelReady(true);

                // Start facial landmark detection
                animationId = requestAnimationFrame(detectFrame);

                // Request initial server-generated challenge
                await loadServerChallenge();


            } catch (error) {

                releaseResources();

                if (!cancelled) {

                    setError(
                        "Unable to initialize camera or " +
                        "facial landmark detection. " +
                        error.message
                    );
                }
            }
        }


        initialize();


        // Cleanup when leaving the page
        return () => {

            cancelled = true;

            latestFrameRef.current = null;

            livenessDetectorRef.current?.reset();

            livenessDetectorRef.current = null;

            serverChallengeRef.current = null;

            requestChallengeRef.current = null;

            releaseResources();
        };

    }, [mode]);

    function restartLiveness() {

        if (submitting || challengeLoading) {
            return;
        }

        requestChallengeRef.current?.();
    }

    function hasActiveServerChallenge() {

        const challenge = serverChallengeRef.current;

        return Boolean(
            challenge &&
            performance.now() < challenge.localExpiresAt
        );
    }


    function captureFace() {

        const video = videoRef.current;
        const latest = latestFrameRef.current;


        // Validate the current camera state
        if (
            !hasActiveServerChallenge() ||
            !video ||
            video.readyState < 2 ||
            !video.videoWidth ||
            !video.videoHeight ||
            !latest ||
            latest.faceCount !== 1 ||
            !latest.completed ||
            latest.direction !== "center" ||
            performance.now() - latest.timestamp > 500
        ) {

            return;
        }


        // Create a temporary canvas
        const canvas = document.createElement("canvas");

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;


        const context = canvas.getContext("2d");

        if (!context) return;


        // Capture the current video frame
        context.drawImage(
            video,
            0,
            0,
            canvas.width,
            canvas.height
        );


        // Convert the captured frame into JPEG
        const image = canvas.toDataURL(
            "image/jpeg",
            0.9
        );


        // Store temporarily for local preview
        setExtractionResult(null);
        setCapturedImage(image);
        setStorageConsentGiven(false);
    }

    // Register facial profile during controlled storage testing
    async function submitFaceStorage() {

        if (
            !hasActiveServerChallenge() ||
            !storageTestEnabled ||
            !storageConsentGiven ||
            !capturedImage ||
            submitting
        ) {
            return;
        }

        setSubmitting(true);
        setExtractionResult(null);

        try {

            // Convert captured JPEG into binary image
            const imageResponse = await fetch(capturedImage);

            const imageBlob = await imageResponse.blob();

            // Register facial profile
            const result = await testFaceStorage(imageBlob);

            setExtractionResult({
                success: true,
                message: result.message
            });

            // Notify parent component
            if (onRegistered) {
                onRegistered();
            }

        } catch (error) {

            setExtractionResult({
                success: false,
                message: error.message
            });

        } finally {

            setSubmitting(false);
        }
    }

    // Verify captured facial image
    async function submitFaceVerification() {

        if (
            !hasActiveServerChallenge() ||
            !isVerification ||
            !verificationTestEnabled ||
            !capturedImage ||
            submitting
        ) {
            return;
        }

        setSubmitting(true);
        setExtractionResult(null);

        try {

            // Convert captured JPEG into binary data
            const imageResponse = await fetch(capturedImage);

            const imageBlob = await imageResponse.blob();

            // Send image to verification API
            const result = await testFaceVerification(imageBlob);

            // Display verification result
            setExtractionResult({
                success: result.verified,
                message: result.message,
                similarity: result.similarity,
                threshold: result.threshold
            });

        } catch (error) {

            setExtractionResult({
                success: false,
                message: error.message
            });

        } finally {

            setSubmitting(false);
        }
    }

    // Test facial embedding extraction
    async function submitFaceExtraction() {

        if (
            !hasActiveServerChallenge() ||
            !import.meta.env.DEV ||
            !capturedImage ||
            submitting
        ) {
            return;
        }

        setSubmitting(true);
        setExtractionResult(null);

        try {

            // Convert captured JPEG data URL into a Blob
            const imageResponse = await fetch(capturedImage);

            const imageBlob = await imageResponse.blob();

            // Submit image to facial extraction API
            const result = await testFaceExtraction(imageBlob);

            setExtractionResult({
                success: true,
                message: result.message ||
                    "Facial embedding extracted successfully."
            });

        } catch (error) {

            setExtractionResult({
                success: false,
                message: error.message
            });

        } finally {

            setSubmitting(false);
        }
    }


    return (

        <div className="face-camera">

            {error && (

                <div className="ua-alert ua-alert-error">
                    {error}
                </div>

            )}

            <div className={
                `face-camera-container ${
                    capturedImage ? "face-camera-captured" : ""
                }`
            }>

                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedData={() => setReady(true)}
                />

                <canvas
                    ref={canvasRef}
                    className="face-landmark-canvas"
                />

                {ready && !error && (

                    <div className="face-camera-guide" />

                )}

                {capturedImage && (
                    <img
                        className="face-captured-image"
                        src={capturedImage}
                        alt="Captured facial image"
                    />
                )}

            </div>


            {!ready && !error && (

                <p>Starting camera...</p>

            )}


            {ready && !modelReady && !error && (

                <p>Loading facial landmark model...</p>

            )}

            {challengeLoading && !error && (

                <p>
                    Requesting liveness challenge...
                </p>

            )}

            {challengeError && !error && (

                <div className="face-liveness-challenge">

                    <p
                        role="alert"
                        className="face-detection-warning"
                    >
                        {challengeError}
                    </p>

                    <button
                        type="button"
                        className="ua-btn"
                        disabled={challengeLoading || submitting}
                        onClick={restartLiveness}
                    >
                        Restart Challenge
                    </button>

                </div>

            )}

            {modelReady && !error && (

                <div className="face-detection-status">

                    {faceCount === null && (

                        <p>Starting facial detection...</p>

                    )}

                    {faceCount === 0 && (

                        <p className="face-detection-warning">
                            No face detected.
                        </p>

                    )}

                    {faceCount === 1 && (

                        <>
                            <p className="face-detection-success">
                                Face detected successfully.
                            </p>
                        </>

                    )}

                    {faceCount > 1 && (

                        <p className="face-detection-warning">
                            Multiple faces detected.
                            Only one person is allowed.
                        </p>

                    )}

                </div>

            )}

            {modelReady && !error &&
                livenessStatus &&
                !livenessStatus.completed && (

                <div className="face-liveness-challenge">

                    <h4>Liveness Verification</h4>

                    <div className="face-liveness-timer">

                        Time remaining: {
                            livenessStatus.remainingSeconds
                        } seconds

                    </div>

                    <div className="face-blink-count">

                        {livenessStatus.completedChallenges} /
                        {livenessStatus.totalChallenges}

                    </div>

                    <progress
                        className="face-blink-progress"
                        value={
                            livenessStatus.completedChallenges
                        }
                        max={
                            livenessStatus.totalChallenges
                        }
                    />


                    {livenessStatus.phase === "waiting" && (

                        <p>
                            Position your face inside the guide.
                        </p>

                    )}


                    {livenessStatus.phase === "center" && (

                        <p className="face-liveness-instruction">
                            Please face forward.
                        </p>

                    )}


                    {livenessStatus.phase === "action" && (

                        <div className="face-liveness-instruction">

                            {livenessStatus.currentChallenge
                                === "blink" && (

                                 <>
                                    <p>Blink both eyes twice.</p>

                                    <p>
                                        Blinks: {
                                            livenessStatus.blinkCount
                                        } / 2
                                    </p>
                                </>

                            )}

                            {livenessStatus.currentChallenge
                                === "left" && (

                                <p>
                                    Turn your head to the left
                                    and hold briefly.
                                </p>

                            )}

                            {livenessStatus.currentChallenge
                                === "right" && (

                                <p>
                                    Turn your head to the right
                                    and hold briefly.
                                </p>

                            )}

                        </div>

                    )}


                    {livenessStatus.phase === "completed" && (

                        <p className="face-detection-success">

                            All liveness challenges completed!

                        </p>

                    )}


                    {livenessStatus.phase === "expired" && (

                        <p className="face-detection-warning">

                            Time limit exceeded.
                            Please restart the challenge.

                        </p>

                    )}


                    <button
                        type="button"
                        className="ua-btn"
                        disabled={submitting || challengeLoading}
                        onClick={restartLiveness}
                    >
                        Restart Challenge
                    </button>

                </div>

            )}

            
            {modelReady && !error &&
                faceCount === 1 &&
                livenessStatus?.completed && (

                <div className="face-capture-controls">

                    <p className="face-detection-success">
                        Liveness verification completed!
                    </p>

                    {!capturedImage ? (

                        <>
                            <p>Face forward to capture your image.</p>

                            <button
                                type="button"
                                className="ua-btn ua-btn-primary"
                                disabled={
                                    submitting ||
                                    headStatus?.direction !== "center"
                                }
                                onClick={captureFace}
                            >
                                Capture Face
                            </button>
                        </>

                    ) : (

                        <>
                            <p className="face-detection-success">
                                Facial image captured successfully!
                            </p>

                            <p className="ua-muted">

                                {isVerification

                                    ? "Submit your captured facial image to compare it with your registered facial profile. No new facial profile will be stored."

                                    : import.meta.env.DEV

                                        ? "You may submit this image for facial extraction testing or controlled registration when enabled."

                                        : "Preview only. Your image has not been uploaded or registered."
                                }

                            </p>

                            {!isVerification && import.meta.env.DEV && (

                                <button
                                    type="button"
                                    className="ua-btn ua-btn-primary"
                                    disabled={submitting}
                                    onClick={submitFaceExtraction}
                                >
                                    {submitting
                                        ? "Processing Facial Image..."
                                        : "Test Facial Extraction"
                                    }
                                </button>

                            )}

                            {isVerification && verificationTestEnabled && (

                                <button
                                    type="button"
                                    className="ua-btn ua-btn-primary"
                                    disabled={submitting}
                                    onClick={submitFaceVerification}
                                >

                                    {submitting
                                        ? "Verifying Facial Identity..."
                                        : "Verify Face (Test)"
                                    }

                                </button>

                            )}

                            {storageTestEnabled && (

                                <div className="face-consent">

                                    <label className="face-consent-checkbox">

                                        <input
                                            type="checkbox"
                                            checked={storageConsentGiven}
                                            disabled={submitting}
                                            onChange={(event) =>
                                                setStorageConsentGiven(event.target.checked)
                                            }
                                        />

                                        <span>
                                            I agree to store my facial embedding
                                            in Firebase for development testing.
                                        </span>

                                    </label>

                                    <button
                                        type="button"
                                        className="ua-btn ua-btn-primary"
                                        disabled={
                                            submitting ||
                                            !storageConsentGiven
                                        }
                                        onClick={submitFaceStorage}
                                    >
                                        {submitting
                                            ? "Processing Facial Image..."
                                            : "Test Face Registration"
                                        }
                                    </button>

                                </div>

                            )}

                            {extractionResult && (

                                <p className={
                                    extractionResult.success
                                        ? "face-detection-success"
                                        : "face-detection-warning"
                                }>
                                    {extractionResult.message}
                                </p>

                            )}

                            {isVerification &&
                                extractionResult &&
                                typeof extractionResult.similarity === "number" && (

                                <div className="face-detection-status">

                                    <p>
                                        Similarity Score: {
                                            extractionResult.similarity.toFixed(4)
                                        }
                                    </p>

                                    <p>
                                        Threshold: {
                                            extractionResult.threshold
                                        }
                                    </p>

                                </div>

                            )}

                            <button
                                type="button"
                                className="ua-btn"
                                disabled={submitting}
                                onClick={() => {
                                    setCapturedImage(null);
                                    setExtractionResult(null);
                                    setStorageConsentGiven(false);
                                }}
                            >
                                Retake Photo
                            </button>
                        </>

                    )}

                    <button
                        type="button"
                        className="ua-btn"
                        disabled={submitting}
                        onClick={restartLiveness}
                    >
                        Restart Challenge
                    </button>

                </div>

            )}




            <button
                type="button"
                className="ua-btn"
                onClick={onClose}
            >
                Close Camera
            </button>

        </div>
    );
}
