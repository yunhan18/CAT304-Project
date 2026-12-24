import { useState } from "react";

import { ScanFace } from "lucide-react";

import FaceRegistration from "./FaceRegistration.jsx";

import "./FaceRecognition.css";


export default function FaceEnrollmentPrompt({
    onContinue
}) {

    const [registerNow, setRegisterNow] =
        useState(false);


    const registrationAvailable =

        import.meta.env.DEV &&

        import.meta.env.VITE_FACE_LIVE_TEST_MODE === "true" &&

        import.meta.env.VITE_FACE_STORAGE_TEST_MODE === "true";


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

                                Facial registration testing is
                                currently unavailable.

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