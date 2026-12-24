
import { useEffect, useState } from "react";
import {
    ScanFace,
    Camera,
    Trash2
} from "lucide-react";

import {
    api,
    deleteApplicationFaceProfile,
    FACE_ENROLLMENT_CONSENT_VERSION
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
    const [applicationRegistered, setApplicationRegistered] = useState(false);
    const [enrollmentEnabled, setEnrollmentEnabled] = useState(false);
    const [enrollmentConsentVersion, setEnrollmentConsentVersion] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [cameraOpen, setCameraOpen] = useState(false);
    const [consentGiven, setConsentGiven] = useState(false);

    const [verificationConsentGiven, setVerificationConsentGiven] =
        useState(false);

    const liveTestEnabled =
        import.meta.env.DEV &&
        import.meta.env.VITE_FACE_LIVE_TEST_MODE === "true";
    
    const applicationEnrollmentAvailable =
        enrollmentEnabled &&
        enrollmentConsentVersion ===
        FACE_ENROLLMENT_CONSENT_VERSION;

    const registrationAvailable =
        applicationEnrollmentAvailable ||
        (!enrollmentEnabled && liveTestEnabled);

    const verificationTestEnabled =
        !enrollmentEnabled &&
        liveTestEnabled &&
        import.meta.env.VITE_FACE_VERIFICATION_TEST_MODE === "true";

    const [deleting, setDeleting] = useState(false);

    const [deletionStatus, setDeletionStatus] = useState(null);


    // Check facial registration status
    useEffect(() => {

        let cancelled = false;

        async function checkStatus() {

            try {

                const result = await api("face/status");

                if (!cancelled) {

                    setRegistered(result.registered === true);

                    setApplicationRegistered(
                        result.applicationRegistered === true
                    );

                    setEnrollmentEnabled(
                        result.enrollmentEnabled === true
                    );

                    setEnrollmentConsentVersion(
                        result.enrollmentConsentVersion || null
                    );

                }

            } catch (error) {

                if (!cancelled) {

                    setError(
                        error.message ||
                        "Unable to check facial registration status."
                    );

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

            const result = await deleteApplicationFaceProfile(confirmed);

            // Reset registration state
            setRegistered(false);

            setApplicationRegistered(false);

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

                    {registered &&
                        enrollmentEnabled &&
                        !applicationRegistered && (

                        <div className="ua-alert ua-alert-error">

                            This profile was previously registered during
                            development testing. Delete it and register
                            your face again before using facial recognition
                            for attendance.

                        </div>

                    )}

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
                                Facial recognition is used to verify your
                                identity for attendance purposes.
                            </p>

                            <p>
                                During facial registration, a short silent video
                                will be recorded to capture your facial movements
                                and complete the liveness challenges.
                            </p>

                            <p>
                                When submitted, the recorded video will be sent
                                to the backend and AI service for temporary
                                facial recognition processing.
                            </p>

                            <p>

                                {applicationEnrollmentAvailable

                                    ? "Your numerical facial embedding will be stored in Firebase after you provide explicit consent. You can remove your facial profile through account settings."

                                    : "Facial extraction testing does not store a facial embedding. Controlled registration testing stores your numerical facial embedding after additional consent."

                                }

                            </p>

                            <p>
                                Facial registration is optional. You may delete
                                your registered facial profile through your
                                account settings.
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
                            disabled={!consentGiven || !registrationAvailable || deleting}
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
                                    : "Delete Facial Profile"
                                }
                            </button>

                        </div>

                    )}

                    {cameraOpen && (

                        <FaceCamera

                            mode={
                                registered
                                    ? "verification"
                                    : applicationEnrollmentAvailable
                                        ? "enrollment"
                                        : "registration"
                            }

                            enrollmentConsentVersion={enrollmentConsentVersion}

                            onClose={() => {

                                setCameraOpen(false);

                                setVerificationConsentGiven(false);
                            }}

                            onRegistered={() => {

                                setRegistered(true);

                                setApplicationRegistered(
                                    applicationEnrollmentAvailable
                                );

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
