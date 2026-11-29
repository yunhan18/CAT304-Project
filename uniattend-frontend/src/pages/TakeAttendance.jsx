import { useState } from "react";

import {
    ArrowLeft,
    ScanFace,
    Clock3,
    MapPin,
    ShieldCheck,
    UserRound,
    Navigation
} from "lucide-react";

import {
    studentProfile
} from "../data/portalData";

import {
    getCourse,
    getStudentStatus,
    canTakeAttendance,
    isSessionActive,
    getAttendanceMessage,
    formatDate,
    formatTime,
    formatTimeRange
} from "../utils/portal";

import {
    PageHeading,
    Status,
    LiveBadge
} from "../components/PortalUI";


export default function TakeAttendance({
                                           session,
                                           student = studentProfile,
                                           clock,
                                           onBack,
                                           onRequestReview
                                       }) {
    const [error, setError] = useState("");

    const course = getCourse(session?.code);

    const config = session?.attendance;

    const status = getStudentStatus(session, student.matric);

    const available = canTakeAttendance(session, clock, student.matric);

    const manual =
        config?.method === "Manual verification";

    const requiresLocation =
        config?.method ===
        "Facial recognition + location";


    function submitRequest() {
        const submitted = onRequestReview(session.id);

        if (!submitted) {
            setError(
                "Unable to submit attendance. The session may have closed."
            );
        } else {
            setError("");
        }
    }


    return (
        <div className="page check-in-page">
            <button
                className="text-button"
                onClick={onBack}
            >
                <ArrowLeft size={18} />
                Back to attendance
            </button>

            <PageHeading
                title="Attendance check-in"
                subtitle={
                    course
                        ? `${course.code} · ${course.name}`
                        : "Class attendance"
                }
            />

            {session && (
                <section className="panel">
                    <div className="panel-heading">
                        <h2>Class details</h2>

                        {isSessionActive(session, clock) && (
                            <LiveBadge />
                        )}
                    </div>

                    <p className="muted">
                        {formatDate(session.date)}
                    </p>

                    <div className="detail-meta">
                        <span>
                            <Clock3 size={20} />
                            {formatTimeRange(session)}
                        </span>

                        <span>
                            <MapPin size={20} />
                            {session.location}
                        </span>
                    </div>

                    {config && (
                        <div className="managed-settings">
                            <div>
                                <span>Attendance window</span>

                                <strong>
                                    {formatTime(config.opens)}
                                    {" – "}
                                    {formatTime(config.closes)}
                                </strong>
                            </div>

                            <div>
                                <span>Verification method</span>
                                <strong>{config.method}</strong>
                            </div>
                        </div>
                    )}

                    <Status value={status} />
                </section>
            )}

            {!available ? (
                <section className="panel check-in-closed">
                    <ShieldCheck size={48} />

                    <h2>
                        {status === "Present"
                            ? "Attendance recorded"
                            : status === "Pending Review"
                                ? "Awaiting lecturer review"
                                : "Check-in unavailable"}
                    </h2>

                    <p className="muted">
                        {getAttendanceMessage(session, clock, student.matric)}
                    </p>

                    <button
                        className="secondary-button"
                        onClick={onBack}
                    >
                        Return to attendance
                    </button>
                </section>

            ) : manual ? (
                <section className="panel manual-check-in">
                    <div className="manual-icon">
                        <UserRound size={40} />
                    </div>

                    <h2>Manual attendance verification</h2>

                    <p className="muted">
                        Submit your attendance request.
                        Your lecturer will review and confirm
                        your attendance status.
                    </p>

                    <button
                        className="primary-button"
                        onClick={submitRequest}
                    >
                        Request attendance verification
                    </button>

                    {error && (
                        <p className="feedback error" role="alert">
                            {error}
                        </p>
                    )}
                </section>

            ) : (
                <>
                    <section className="verification-panel">
                        <div className="verification-frame">
                            <ScanFace
                                size={105}
                                strokeWidth={1.1}
                            />

                            <div className="scan-line" />
                        </div>

                        <h2>Identity verification</h2>

                        <p>
                            Facial recognition is currently unavailable.
                        </p>
                    </section>

                    {requiresLocation && (
                        <section className="panel">
                            <h2>Location verification</h2>

                            <div className="detail-meta">
                                <span>
                                    <Navigation size={20} />
                                    {session.location}
                                </span>
                            </div>

                            <p className="muted">
                                You must be within the lecturer's
                                configured attendance area.
                            </p>

                            <p className="muted">
                                Location verification is currently unavailable.
                            </p>
                        </section>
                    )}

                    <section className="panel">
                        <p className="muted">
                            Please contact your lecturer if you
                            cannot complete attendance verification.
                        </p>
                    </section>
                </>
            )}
        </div>
    );
}