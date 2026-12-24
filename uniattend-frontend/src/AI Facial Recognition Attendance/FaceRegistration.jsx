
import { useEffect, useState } from "react";
import {
    ScanFace,
    Camera,
    Trash2
} from "lucide-react";

import {
    api,
    testFaceDeletion
} from "../User and System Management/api.js";

import FaceCamera from "./FaceCamera.jsx";
import "./FaceRecognition.css";


export default function FaceRegistration({

    onEnrollmentComplete,

    onSkip

} = {}) {

    const isEnrollment =
    typeof onEnrollmentComplete === "function";

    const [registered, setRegistered] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [cameraOpen, setCameraOpen] = useState(false);
    const [consentGiven, setConsentGiven] = useState(false);

    const [verificationConsentGiven, setVerificationConsentGiven] =
        useState(false);

    const liveTestEnabled =
        import.meta.env.DEV &&
        import.meta.env.VITE_FACE_LIVE_TEST_MODE === "true";

    const verificationTestEnabled =
        liveTestEnabled &&
        import.meta.env.VITE_FACE_VERIFICATION_TEST_MODE === "true";

    const [deleting, setDeleting] = useState(false);

    const [deletionStatus, setDeletionStatus] = useState(null);

    const deletionTestEnabled =
        import.meta.env.DEV &&
        import.meta.env.VITE_FACE_DELETION_TEST_MODE === "true";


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

    // Delete the registered facial profile
    async function handleFaceDeletion() {

        if (
            !registered ||
            !deletionTestEnabled ||
            deleting ||
            cameraOpen
        ) {
            return;
        }

        // Ask the student to confirm deletion
        const confirmed = window.confirm(
            "Are you sure you want to delete your facial profile?\n\n" +
            "Your stored facial embedding will be removed. " +
            "You must register again before using facial verification."
        );

        if (!confirmed) return;

        setDeleting(true);
        setDeletionStatus(null);

        try {

            const result = await testFaceDeletion(confirmed);

            // Reset registration state
            setRegistered(false);

            setCameraOpen(false);

            setConsentGiven(false);

            setVerificationConsentGiven(false);

            setDeletionStatus({
                success: true,
                message: result.message
            });

        } catch (error) {

            setDeletionStatus({
                success: false,
                message: error.message
            });

        } finally {

            setDeleting(false);
        }
    }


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

                    {deletionStatus && (

                        <div
                            role={deletionStatus.success ? "status" : "alert"}
                            className={
                                deletionStatus.success
                                    ? "ua-alert ua-alert-success"
                                    : "ua-alert ua-alert-error"
                            }
                        >
                            {deletionStatus.message}
                        </div>

                    )}

                    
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
                                During facial recognition testing, a short silent
                                video will be recorded to capture your facial
                                movements and liveness challenges.
                            </p>

                            <p>
                                When submitted, the recorded video will be sent
                                to the backend and AI service for temporary
                                facial recognition processing. The video will
                                not be stored in Firebase.
                            </p>

                            <p>
                                Facial extraction testing does not store a
                                facial embedding. Controlled registration
                                stores your numerical facial embedding in
                                Firebase after additional consent.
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
                            disabled={!consentGiven || !liveTestEnabled || deleting}
                            onClick={() => setCameraOpen(true)}
                        >
                            <Camera size={18} />
                            Open Camera
                        </button>

                    )}

                    {!isEnrollment &&
                        registered &&
                        verificationTestEnabled &&
                        !cameraOpen && (

                        <div className="face-consent">

                            <h4>Facial Verification Testing</h4>

                            <p>
                                Test your registered facial profile using
                                a recorded liveness video. This test does not
                                record attendance or modify your stored
                                facial profile.
                            </p>

                            <p>
                                The recorded video will be sent to the backend
                                and AI service to validate your liveness
                                challenges and facial identity. The video will
                                not be stored in Firebase.
                            </p>

                            <label className="face-consent-checkbox">

                                <input
                                    type="checkbox"
                                    checked={verificationConsentGiven}
                                    onChange={(event) =>
                                        setVerificationConsentGiven(
                                            event.target.checked
                                        )
                                    }
                                />

                                <span>
                                    I agree to record and process my liveness
                                    video for identity verification testing.
                                </span>

                            </label>

                            <button
                                type="button"
                                className="ua-btn ua-btn-primary"
                                disabled={!verificationConsentGiven || deleting}
                                onClick={() => setCameraOpen(true)}
                            >
                                <ScanFace size={18} />
                                Test Face Verification
                            </button>

                        </div>

                    )}

                    {!isEnrollment &&
                        registered &&
                        deletionTestEnabled &&
                        !cameraOpen && (

                        <div className="face-delete-section">

                            <h4>Remove Facial Profile</h4>

                            <p className="ua-muted">
                                Delete your registered facial embedding.
                                You will need to register your face again
                                before using facial verification.
                            </p>

                            <button
                                type="button"
                                className="ua-btn face-delete-button"
                                disabled={deleting}
                                onClick={handleFaceDeletion}
                            >
                                <Trash2 size={18} />

                                {deleting
                                    ? "Deleting Facial Profile..."
                                    : "Delete Facial Profile (Test)"
                                }
                            </button>

                        </div>

                    )}

                    {cameraOpen && (

                        <FaceCamera

                            mode={registered ? "verification" : "registration"}

                            onClose={() => {

                                setCameraOpen(false);

                                setVerificationConsentGiven(false);
                            }}

                            onRegistered={() => {

                                setRegistered(true);

                                setCameraOpen(false);

                                setConsentGiven(false);

                                // Continue onboarding after successful registration
                                onEnrollmentComplete?.();

                            }}

                        />

                    )}
                </>
            )}

            {isEnrollment && !cameraOpen && !deleting && (

                <div className="face-consent">

                    <button

                        type="button"

                        className="ua-btn ua-btn-full"

                        onClick={
                            registered
                                ? onEnrollmentComplete
                                : onSkip
                        }

                    >

                        {registered
                            ? "Continue to Dashboard"
                            : "Skip for Now"
                        }

                    </button>

                </div>

            )}

        </section>
    );
}
