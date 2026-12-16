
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
    const [consentGiven, setConsentGiven] = useState(false);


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

                        <div className="face-consent">

                            <h4>Facial Data Consent</h4>

                            <p>
                                Facial recognition is used to verify
                                your identity for attendance purposes.
                            </p>

                            <p>
                                The completed registration system will
                                store a numerical facial embedding
                                instead of your original photograph.
                            </p>

                            <p>
                                {import.meta.env.DEV
                                    ? "During development testing, captured facial images may be sent to the backend and AI service. Facial extraction testing does not store an embedding. Controlled registration testing stores your facial embedding in Firebase after additional consent."
                                    : "Your captured image remains in your browser during the preview stage."
                                }
                            </p>

                            <label className="face-consent-checkbox">

                                <input
                                    type="checkbox"
                                    checked={consentGiven}
                                    onChange={(event) => {

                                        const accepted = event.target.checked;

                                        setConsentGiven(accepted);

                                        if (!accepted) {
                                            setCameraOpen(false);
                                        }
                                    }}
                                />

                                <span>
                                    I understand and agree to the
                                    facial data processing described above.
                                </span>

                            </label>

                        </div>

                    )}

                    {!registered && !cameraOpen && (

                        <button
                            type="button"
                            className="ua-btn ua-btn-primary"
                            disabled={!consentGiven}
                            onClick={() => setCameraOpen(true)}
                        >
                            <Camera size={18} />
                            Open Camera
                        </button>

                    )}

                    {cameraOpen && (

                        <FaceCamera
                            onClose={() => setCameraOpen(false)}

                            onRegistered={() => {

                                setRegistered(true);

                                setCameraOpen(false);

                                setConsentGiven(false);
                            }}
                        />

                    )}
                </>
            )}

        </section>
    );
}
