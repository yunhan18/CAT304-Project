
import { useEffect, useRef, useState } from "react";

import { createFaceLandmarker } from "./FaceLandmarker.js";

import { createBlinkDetector } from "./BlinkDetection.js";

import "./FaceRecognition.css";


export default function FaceCamera({ onClose }) {

    const videoRef = useRef(null);
    const canvasRef = useRef(null);

    const [error, setError] = useState("");
    const [ready, setReady] = useState(false);

    const [modelReady, setModelReady] = useState(false);
    const [faceCount, setFaceCount] = useState(null);
    const [landmarkCount, setLandmarkCount] = useState(0);
    const [blinkStatus, setBlinkStatus] = useState(null);


    // Initialize webcam and MediaPipe
    useEffect(() => {

        let stream = null;
        let landmarker = null;
        let animationId = null;

        let cancelled = false;
        let lastVideoTime = -1;
        let lastDetectionTime = -Infinity;
        const blinkDetector = createBlinkDetector();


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

                    setLandmarkCount(
                        faces.length === 1
                            ? faces[0].length
                            : 0
                    );

                    drawLandmarks(faces);
                    const blinkResult = blinkDetector.update(result,timestamp);
                    setBlinkStatus(blinkResult);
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
                animationId =
                    requestAnimationFrame(detectFrame);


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

            releaseResources();
        };

    }, []);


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

                            <p>
                                Facial landmarks: {landmarkCount}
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
                faceCount === 1 && blinkStatus && (

                <div className="face-blink-challenge">

                <h4>Blink Challenge</h4>

                <p>Please blink both eyes twice.</p>

                <div className="face-blink-count">

                    {blinkStatus.blinkCount} /
                    {blinkStatus.requiredBlinks}

                </div>

                <progress
                    className="face-blink-progress"
                    value={blinkStatus.blinkCount}
                    max={blinkStatus.requiredBlinks}
                />

                <div className="face-blink-scores">

                    <span>
                        Left eye: {
                            blinkStatus.leftEyeScore
                                ?.toFixed(2) ?? "N/A"
                        }
                    </span>

                    <span>
                        Right eye: {
                            blinkStatus.rightEyeScore
                                ?.toFixed(2) ?? "N/A"
                        }
                    </span>

                </div>

                {blinkStatus.completed ? (

                    <p className="face-detection-success">
                        Blink challenge completed successfully!
                    </p>

                ) : (

                    <p>
                        {blinkStatus.eyeState === "closed"
                            ? "Eyes closed"
                            : blinkStatus.eyeState === "open"
                                ? "Eyes open"
                                : "Waiting for open eyes"}
                    </p>

                )}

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
