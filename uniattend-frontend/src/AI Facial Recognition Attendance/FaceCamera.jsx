
import { useEffect, useRef, useState } from "react";

import { createFaceLandmarker } from "./FaceLandmarker.js";

import { createLivenessDetector } from "./LivenessDetection.js";

import { detectHeadMovement } from "./HeadMovementDetection.js";

import {
    testLiveFaceExtraction,
    testLiveFaceStorage,
    testLiveFaceVerification,
    requestFaceChallenge,
    requestApplicationFaceChallenge,
    registerApplicationFace,
    FACE_ENROLLMENT_CONSENT_VERSION,
    requestAttendanceFaceChallenge,
    verifyApplicationAttendance,
    FACE_ATTENDANCE_CONSENT_VERSION
} from "../User and System Management/api.js";

import "./FaceRecognition.css";

import {
    startLivenessRecording
} from "./LivenessRecorder.js";


export default function FaceCamera({

    onClose,

    onRegistered,

    onAttendanceRecorded,

    mode = "registration",

    enrollmentConsentVersion = null,

    attendanceConsentVersion = null,

    attendanceSessionId = null,

    attendanceAttemptId = null

}) {

    const videoRef = useRef(null);
    const canvasRef = useRef(null);

    const [error, setError] = useState("");
    const [ready, setReady] = useState(false);

    const [modelReady, setModelReady] = useState(false);
    const [faceCount, setFaceCount] = useState(null);
    const [livenessStatus, setLivenessStatus] = useState(null);
    const [headStatus, setHeadStatus] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [extractionResult, setExtractionResult] = useState(null);
    const [storageConsentGiven, setStorageConsentGiven] = useState(false);
    const [challengeLoading, setChallengeLoading] = useState(false);

    const [challengeError, setChallengeError] = useState("");

    const [evidenceStatus, setEvidenceStatus] = useState("idle");

    const isVerification = mode === "verification";

    const isApplicationEnrollment = mode === "enrollment";

    const isApplicationAttendance = mode === "attendance";

    const applicationAttendanceReady =
        isApplicationAttendance &&
        attendanceConsentVersion ===
            FACE_ATTENDANCE_CONSENT_VERSION &&
            typeof attendanceSessionId === "string" &&
            attendanceSessionId.length > 0 &&
            typeof attendanceAttemptId === "string" &&
            attendanceAttemptId.length > 0;

    const applicationEnrollmentReady = 
        isApplicationEnrollment &&
        enrollmentConsentVersion ===
            FACE_ENROLLMENT_CONSENT_VERSION;

    const liveTestEnabled =
        !isApplicationEnrollment &&
        !isApplicationAttendance &&
        import.meta.env.DEV &&
        import.meta.env.VITE_FACE_LIVE_TEST_MODE === "true";

    const verificationTestEnabled =
        liveTestEnabled &&
        import.meta.env.VITE_FACE_VERIFICATION_TEST_MODE === "true";

    const storageTestEnabled =
        !isVerification &&
        liveTestEnabled &&
        import.meta.env.VITE_FACE_STORAGE_TEST_MODE === "true";

    const latestFrameRef = useRef(null);

    const livenessDetectorRef = useRef(null);

    const serverChallengeRef = useRef(null);

    const requestChallengeRef = useRef(null);

    const recordingRef = useRef(null);

    const evidenceRef = useRef(null);

    const submissionRef = useRef(null);

    // Discard previous liveness evidence
    function discardLivenessEvidence(updateStatus = true) {

        const activeRecording = recordingRef.current;

        recordingRef.current = null;

        evidenceRef.current = null;


        if (activeRecording) {

            activeRecording.recorder.discard();
        }


        if (updateStatus) {

            setEvidenceStatus("idle");
        }
    }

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

            discardLivenessEvidence();

            // Clear the previous challenge and captured image
            livenessDetectorRef.current = null;

            serverChallengeRef.current = null;

            latestFrameRef.current = null;

            setExtractionResult(null);

            setStorageConsentGiven(false);

            setLivenessStatus(null);

            setChallengeError("");

            setChallengeLoading(true);


            try {

                const requestStartedAt = performance.now();

                let challenge;

                if (isApplicationAttendance) {

                    if (!applicationAttendanceReady) {

                        throw new Error(
                            "Facial attendance preparation is required."
                        );
                    }

                    challenge = await requestAttendanceFaceChallenge(
                        attendanceSessionId,
                        attendanceAttemptId
                    );

                } else if (isApplicationEnrollment) {

                    challenge = await requestApplicationFaceChallenge();

                } else {

                    challenge = await requestFaceChallenge(mode);
                }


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

        // Invalidate an unsuccessful challenge
        function invalidateEvidenceChallenge(message) {

            discardLivenessEvidence();

            livenessDetectorRef.current = null;

            serverChallengeRef.current = null;

            latestFrameRef.current = null;

            setLivenessStatus(null);

            setExtractionResult(null);

            setStorageConsentGiven(false);

            setChallengeError(message);
        }


        // Begin recording liveness evidence
        function beginEvidenceRecording(serverChallenge) {

            const recorder = startLivenessRecording(stream);


            const attempt = {

                recorder: recorder,

                challengeId: serverChallenge.challengeId,

                stopping: false
            };


            recordingRef.current = attempt;

            setEvidenceStatus("recording");


            // Handle the completed recording
            recorder.finished.then(result => {

                // Ignore outdated or cancelled recordings
                if (
                    cancelled ||
                    recordingRef.current !== attempt ||
                    serverChallengeRef.current?.challengeId
                        !== attempt.challengeId
                ) {

                    return;
                }


                recordingRef.current = null;


                if (!result.ok || !attempt.stopping) {

                    invalidateEvidenceChallenge(
                        result.error ||
                            "Liveness recording failed."
                    );

                    return;
                }


                if (
                    performance.now() >=
                    serverChallenge.localExpiresAt
                ) {

                    invalidateEvidenceChallenge(
                        "Liveness challenge expired. Please restart."
                    );

                    return;
                }


                // Store completed video temporarily
                evidenceRef.current = {

                    challengeId: attempt.challengeId,

                    videoBlob: result.videoBlob,

                    durationMs: result.durationMs
                };


                setEvidenceStatus("ready");
            });
        }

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


                    if (!detector || !serverChallenge) {

                        latestFrameRef.current = null;

                    } else if (
                        performance.now() >= serverChallenge.localExpiresAt
                    ) {

                        invalidateEvidenceChallenge(
                            "Liveness challenge expired. Please restart."
                        );

                    } else if (
                        evidenceRef.current ||
                        recordingRef.current?.stopping
                    ) {

                        // Preserve the completed recording while awaiting submission
                        latestFrameRef.current = null;

                    } else {

                        const validFace =
                            faces.length === 1 &&
                            headResult &&
                            headResult.direction !== "unknown";


                        const previousFrame = latestFrameRef.current;


                        const evidenceStarted = Boolean(
                            recordingRef.current ||
                            evidenceRef.current
                        );


                        // Detect interruptions during evidence collection
                        const interrupted =
                            !validFace ||
                            (
                                previousFrame &&
                                timestamp - previousFrame.timestamp > 750
                            );


                        if (evidenceStarted && interrupted) {

                            invalidateEvidenceChallenge(
                                "Liveness recording was interrupted. Please restart."
                            );

                        } else {

                            // Start recording when liveness begins
                            if (
                                validFace &&
                                !evidenceStarted &&
                                detector.getStatus(timestamp).phase === "waiting"
                            ) {

                                try {

                                    beginEvidenceRecording(serverChallenge);

                                } catch (error) {

                                    invalidateEvidenceChallenge(error.message);
                                }
                            }


                            // Continue only if challenge remains active
                            if (livenessDetectorRef.current === detector) {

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


                                // Stop recording after liveness is completed
                                if (
                                    livenessResult.completed &&
                                    recordingRef.current &&
                                    !recordingRef.current.stopping
                                ) {

                                    recordingRef.current.stopping = true;

                                    setEvidenceStatus("finalizing");

                                    recordingRef.current.recorder.stop();
                                }


                                // Discard evidence if liveness expires
                                if (
                                    livenessResult.phase === "expired" &&
                                    (recordingRef.current || evidenceRef.current)
                                ) {

                                    discardLivenessEvidence();
                                }

                            }
                        }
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

            discardLivenessEvidence(false);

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

                if (
                    isApplicationAttendance &&
                    !applicationAttendanceReady
                ) {

                    throw new Error(
                        "Facial attendance consent or preparation is missing."
                    );
                }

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

            submissionRef.current = null;

            discardLivenessEvidence(false);

            latestFrameRef.current = null;

            livenessDetectorRef.current?.reset();

            livenessDetectorRef.current = null;

            serverChallengeRef.current = null;

            requestChallengeRef.current = null;

            releaseResources();
        };

    }, [
        mode,
        attendanceSessionId,
        attendanceAttemptId,
        attendanceConsentVersion
    ]);

    function restartLiveness() {

        if (
            submitting ||
            submissionRef.current ||
            challengeLoading
        ) {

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

    function hasRecordedLivenessEvidence() {

        const evidence = evidenceRef.current;

        const challenge = serverChallengeRef.current;


        return Boolean(

            hasActiveServerChallenge() &&

            evidence &&

            challenge &&

            evidence.challengeId === challenge.challengeId &&

            evidence.videoBlob.size > 0
        );
    }

    // Submit the completed liveness recording
    async function submitLiveFace(testMode) {

        if (
            submitting ||
            submissionRef.current ||
            !hasRecordedLivenessEvidence()
        ) {

            return;
        }


        // Validate application attendance
        if (isApplicationAttendance) {

            if (
                testMode !== "attendance" ||
                !applicationAttendanceReady
            ) {

                return;
            }

        } else if (isApplicationEnrollment) {

            if (
                testMode !== "enrollment" ||
                !applicationEnrollmentReady ||
                !storageConsentGiven
            ) {

                return;
            }

        } else {

            // Validate development testing modes
            if (!liveTestEnabled) return;


            if (
                testMode === "extract-test" &&
                isVerification
            ) {

                return;
            }


            if (
                testMode === "write-test" &&
                (!storageTestEnabled || !storageConsentGiven)
            ) {

                return;
            }


            if (
                testMode === "verification" &&
                (!isVerification || !verificationTestEnabled)
            ) {

                return;
            }


            if (
                !["extract-test", "write-test", "verification"]
                    .includes(testMode)
            ) {

                return;
            }
        }


        const evidence = evidenceRef.current;

        const submission = {};


        submissionRef.current = submission;


        setSubmitting(true);

        setExtractionResult(null);

        setEvidenceStatus("submitted");


        // Prevent local reuse of submitted evidence
        evidenceRef.current = null;

        serverChallengeRef.current = null;

        livenessDetectorRef.current = null;

        latestFrameRef.current = null;


        setStorageConsentGiven(false);


        try {

            let result;


            if (testMode === "attendance") {

                result = await verifyApplicationAttendance(

                    evidence.videoBlob,

                    evidence.challengeId,

                    attendanceSessionId,

                    attendanceAttemptId,

                    attendanceConsentVersion

                );

            } else if (testMode === "enrollment") {

                result = await registerApplicationFace(

                    evidence.videoBlob,

                    evidence.challengeId,

                    enrollmentConsentVersion

                );

            } else if (testMode === "extract-test") {

                result = await testLiveFaceExtraction(

                    evidence.videoBlob,

                    evidence.challengeId

                );

            } else if (testMode === "write-test") {

                result = await testLiveFaceStorage(

                    evidence.videoBlob,

                    evidence.challengeId

                );

            } else {

                result = await testLiveFaceVerification(

                    evidence.videoBlob,

                    evidence.challengeId

                );
            }


            if (submissionRef.current !== submission) {

                return;
            }


            setExtractionResult({

                success: result.passed === true,

                message: result.message,

                reasonCode: result.reasonCode,

                similarity: result.similarity,

                threshold: result.threshold

            });


            // Notify parent after successful facial registration
            if (
                ["enrollment", "write-test"].includes(testMode) &&
                result.passed === true &&
                result.registered === true
            ) {

                onRegistered?.();
            }

            // Notify parent after successful attendance recording
            if (
                testMode === "attendance" &&
                result.passed === true &&
                result.verified === true &&
                result.attendanceRecorded === true
            ) {

                onAttendanceRecorded?.();
            }

        } catch (error) {

            if (submissionRef.current !== submission) {

                return;
            }


            setExtractionResult({

                success: false,

                message: error.message,

                reasonCode: error.reasonCode || null

            });

        } finally {

            if (submissionRef.current === submission) {

                submissionRef.current = null;

                setSubmitting(false);

            }
        }
    }


    return (

        <div className="face-camera">

            {error && (

                <div className="ua-alert ua-alert-error">
                    {error}
                </div>

            )}

            <div className="face-camera-container">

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

            {evidenceStatus === "recording" && (

                <p className="face-detection-warning">

                    Recording liveness evidence...

                </p>

            )}

            {evidenceStatus === "finalizing" && (

                <p>

                    Preparing liveness recording...

                </p>

            )}

            {evidenceStatus === "ready" && (

                <p className="face-detection-success">

                    Liveness evidence recorded successfully!

                </p>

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

                    <ol className="face-detection-status">

                        {serverChallengeRef.current?.challenges.map(
                            (challenge, index) => {

                                const completed =
                                    index < livenessStatus.completedChallenges;

                                const current =
                                    index === livenessStatus.completedChallenges;

                                const instruction =
                                    challenge === "blink"
                                        ? "Blink twice"
                                        : challenge === "left"
                                            ? "Turn left"
                                            : "Turn right";


                                return (

                                    <li
                                        key={challenge}
                                        className={
                                            completed
                                                ? "face-detection-success"
                                                : current
                                                    ? "face-liveness-instruction"
                                                    : "ua-muted"
                                        }
                                    >

                                        {instruction}

                                        {" — "}

                                        {completed
                                            ? "Completed"
                                            : current
                                                ? "Current challenge"
                                                : "Pending"
                                        }

                                    </li>

                                );
                            }
                        )}

                    </ol>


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

            
            {evidenceStatus === "ready" && !error && (

                <div className="face-capture-controls">

                    <p className="face-detection-success">

                        All preliminary liveness challenges completed!

                    </p>

                    <p className="ua-muted">

                        Your liveness recording is ready.
                        Submit the recorded video for server-side
                        facial recognition validation.

                    </p>


                    {!isVerification && liveTestEnabled && (

                        <button

                            type="button"

                            className="ua-btn ua-btn-primary"

                            disabled={submitting}

                            onClick={() =>
                                submitLiveFace("extract-test")
                            }

                        >

                            Test Live Facial Extraction

                        </button>

                    )}


                    {isVerification && verificationTestEnabled && (

                        <button

                            type="button"

                            className="ua-btn ua-btn-primary"

                            disabled={submitting}

                            onClick={() =>
                                submitLiveFace("verification")
                            }

                        >

                            Verify Face (Test)

                        </button>

                    )}

                    {applicationAttendanceReady && (

                        <button

                            type="button"

                            className="ua-btn ua-btn-primary face-attendance-submit"

                            disabled={submitting || challengeLoading}

                            onClick={() => submitLiveFace("attendance")}

                        >

                            Verify Face and Submit Attendance

                        </button>

                    )}


                    {(storageTestEnabled || applicationEnrollmentReady) && (

                        <div className="face-consent">

                            <label className="face-consent-checkbox">

                                <input

                                    type="checkbox"

                                    checked={storageConsentGiven}

                                    disabled={submitting}

                                    onChange={event =>
                                        setStorageConsentGiven(
                                            event.target.checked
                                        )
                                    }

                                />

                                <span>

                                    {isApplicationEnrollment

                                        ? "I agree to register and store my facial embedding in Firebase for attendance identity verification."

                                        : "I agree to store my facial embedding extracted from this liveness video in Firebase for development testing."

                                    }

                                </span>

                            </label>


                            <button

                                type="button"

                                className="ua-btn ua-btn-primary"

                                disabled={
                                    submitting ||
                                    !storageConsentGiven
                                }

                                onClick={() =>

                                    submitLiveFace(

                                        isApplicationEnrollment

                                            ? "enrollment"

                                            : "write-test"

                                    )

                                }

                            >

                                {isApplicationEnrollment

                                    ? "Register Face"

                                    : "Test Live Face Registration"

                                }

                            </button>

                        </div>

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


            {submitting && (

                <p role="status">

                    Validating liveness video and facial identity.
                    Please wait...

                </p>

            )}


            {extractionResult && (

                <div className="face-capture-controls">

                    <p
                        role={extractionResult.success ? "status" : "alert"}
                        className={
                            extractionResult.success
                                ? "face-detection-success"
                                : "face-detection-warning"
                        }
                    >

                        {extractionResult.message}

                    </p>


                    {isVerification &&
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

                        disabled={submitting || challengeLoading}

                        onClick={restartLiveness}

                    >

                        Start New Challenge

                    </button>

                </div>

            )}




            <button
                type="button"
                className="ua-btn"
                disabled={submitting}
                onClick={onClose}
            >
                {isApplicationAttendance
                    ? "Return to Attendance Checks"
                    : "Close Camera"}
            </button>

        </div>
    );
}
