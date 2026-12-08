
import { useEffect, useRef, useState } from "react";
import "./FaceRecognition.css";

export default function FaceCamera({ onClose }) {

    const videoRef = useRef(null);
    const [error, setError] = useState("");
    const [ready, setReady] = useState(false);

    useEffect(() => {

        let stream = null;
        let cancelled = false;

        async function startCamera() {

            try {

                if (!navigator.mediaDevices?.getUserMedia) {
                    throw new Error(
                        "Camera access is unavailable."
                    );
                }

                stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: "user",
                        width: { ideal: 640 },
                        height: { ideal: 480 }
                    },
                    audio: false
                });

                if (cancelled) {
                    stream.getTracks().forEach(
                        track => track.stop()
                    );
                    return;
                }

                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }

            } catch (error) {

                if (!cancelled) {
                    setError(
                        "Unable to access the camera. " +
                        "Please check your camera permissions."
                    );
                }
            }
        }

        startCamera();

        // Stop camera when component is removed
        return () => {

            cancelled = true;

            if (stream) {
                stream.getTracks().forEach(
                    track => track.stop()
                );
            }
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

                {ready && !error && (
                    <div className="face-camera-guide" />
                )}

            </div>

            {!ready && !error && (
                <p>Starting camera...</p>
            )}

            {ready && !error && (
                <p>Position your face inside the guide.</p>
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
