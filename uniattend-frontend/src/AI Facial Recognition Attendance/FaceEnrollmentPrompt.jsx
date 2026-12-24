import { useEffect, useState } from "react";

import { ScanFace } from "lucide-react";

import FaceRegistration from "./FaceRegistration.jsx";

import "./FaceRecognition.css";

import {
    api,
    FACE_ENROLLMENT_CONSENT_VERSION
} from "../User and System Management/api.js";


export default function FaceEnrollmentPrompt({
    onContinue
}) {

    const [registerNow, setRegisterNow] =
        useState(false);


    const [registrationAvailable, setRegistrationAvailable] =
        useState(false);

    const [checkingAvailability, setCheckingAvailability] =
        useState(true);


    useEffect(() => {

        let cancelled = false;


        async function checkAvailability() {

            try {

                const status = await api("face/status");


                if (!cancelled) {

                    const developmentAvailable =

                        import.meta.env.DEV &&

                        import.meta.env.VITE_FACE_LIVE_TEST_MODE === "true" &&

                        import.meta.env.VITE_FACE_STORAGE_TEST_MODE === "true";


                    setRegistrationAvailable(

                        status.registered === false &&

                        (

                            (
                                status.enrollmentEnabled === true &&

                                status.enrollmentConsentVersion ===
                                    FACE_ENROLLMENT_CONSENT_VERSION
                            )

                            ||

                            (
                                status.enrollmentEnabled === false &&

                                developmentAvailable
                            )

                        )

                    );

                }

            } catch {

                if (!cancelled) {

                    setRegistrationAvailable(false);

                }

            } finally {

                if (!cancelled) {

                    setCheckingAvailability(false);

                }
            }
        }


        checkAvailability();


        return () => {

            cancelled = true;

        };

    }, []);


    return (

        <main className="ua-account">

            <div className="ua-auth-wrapper">

                {registerNow ? (

                    <FaceRegistration

                        onEnrollmentComplete={onContinue}

                        onSkip={onContinue}

                    />

                ) : (

                    <div className="ua-auth-card">

                        <div className="ua-auth-header">

                            <div className="ua-brand-row">

                                <div className="brand-icon">

                                    <ScanFace size={23} />

                                </div>

                                <h1 className="ua-brand">

                                    Register Your Face

                                </h1>

                            </div>

                        </div>


                        <div className="face-consent">

                            <p>

                                Set up facial recognition to verify
                                your identity when taking attendance.

                            </p>

                            <p>

                                Facial registration is optional at
                                this stage. You may skip registration
                                and complete it later through your
                                account settings.

                            </p>

                            <p className="ua-muted">

                                A registered facial profile is required
                                before using facial recognition
                                attendance verification.

                            </p>

                        </div>


                        {!registrationAvailable && (

                            <div className="ua-alert">

                                {checkingAvailability

                                    ? "Checking facial enrollment availability..."

                                    : "Facial enrollment is currently unavailable. You may continue to the dashboard."

                                }

                            </div>

                        )}


                        <div className="ua-form">

                            <button

                                type="button"

                                className="ua-btn ua-btn-primary ua-btn-full"

                                disabled={!registrationAvailable}

                                onClick={() => setRegisterNow(true)}

                            >

                                <ScanFace size={18} />

                                Register Face Now

                            </button>


                            <button

                                type="button"

                                className="ua-btn ua-btn-ghost ua-btn-full"

                                onClick={onContinue}

                            >

                                Skip for Now

                            </button>

                        </div>

                    </div>

                )}

            </div>

        </main>

    );
}