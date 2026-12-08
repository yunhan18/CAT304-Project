
import { useEffect, useState } from "react";
import { ScanFace, Camera } from "lucide-react";

import { api } from "../User and System Management/api.js";

import FaceCamera from "./FaceCamera.jsx";
import "./FaceRecognition.css";


export default function FaceRegistration() {

    const [registered, setRegistered] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [cameraOpen, setCameraOpen] = useState(false);


    // Check facial registration status
    useEffect(() => {

        let cancelled = false;

        async function checkStatus() {

            try {

                const result = await api("face/status");

                if (!cancelled) {
                    setRegistered(result.registered);
                }

            } catch (error) {

                if (!cancelled) {
                    setError(error.message);
                }

            } finally {

                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        checkStatus();

        return () => {
            cancelled = true;
        };

    }, []);


    return (
        <section className="ua-card face-registration">

            <div className="ua-settings-heading">

                <div className="ua-settings-icon">
                    <ScanFace size={21} />
                </div>

                <div>
                    <h3>Facial Recognition</h3>

                    <p className="ua-muted">
                        Manage your facial attendance registration.
                    </p>
                </div>

            </div>

            {loading ? (

                <p>Checking registration status...</p>

            ) : error ? (

                <div className="ua-alert ua-alert-error">
                    {error}
                </div>

            ) : (

                <>
                    <div className="face-status">

                        <strong>Registration Status:</strong>

                        <span className={
                            registered
                                ? "face-registered"
                                : "face-unregistered"
                        }>
                            {registered
                                ? "Registered"
                                : "Not Registered"}
                        </span>

                    </div>

                    {!registered && (
                        <p className="ua-muted">
                            Facial registration is required
                            for facial attendance verification.
                        </p>
                    )}

                    {!registered && !cameraOpen && (

                        <button
                            type="button"
                            className="ua-btn ua-btn-primary"
                            onClick={() => setCameraOpen(true)}
                        >
                            <Camera size={18} />
                            Open Camera
                        </button>

                    )}

                    {cameraOpen && (

                        <FaceCamera
                            onClose={() => setCameraOpen(false)}
                        />

                    )}
                </>
            )}

        </section>
    );
}
