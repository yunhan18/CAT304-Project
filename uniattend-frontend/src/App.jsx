import { useEffect, useState } from "react";
import { ScanFace, ArrowLeftRight } from "lucide-react";

import {
    studentProfile,
    lecturerProfile,
    coursesData,
    createRecords,
    ATTENDANCE_STATUSES
} from "./data/portalData";

import {
    getCampusClock,
    loadSessions,
    loadNotifications,
    saveData,
    addScheduledSessions,
    canTakeAttendance,
    hasSessionStarted,
    isSessionEnded,
    validateClass,
    sortSessions,
    SESSION_KEY,
    NOTIFICATION_KEY
} from "./utils/portal";

import Home from "./pages/Home";
import Timetable from "./pages/Timetable";
import TakeAttendance from "./pages/TakeAttendance";
import ClassManagement from "./pages/ClassManagement";
import LecturerAnnouncements from "./pages/LecturerAnnouncements";

import {
    StudentDashboard,
    StudentAttendance,
    StudentNotifications
} from "./pages/StudentPages";

import {
    LecturerDashboard,
    LecturerAttendance,
    LecturerReports
} from "./pages/LecturerPages";

import "./App.css";


const navigation = {
    student: [
        "Overview",
        "Timetable",
        "Attendance",
        "Notifications"
    ],

    lecturer: [
        "Overview",
        "Timetable",
        "Class Management",
        "Attendance",
        "Announcements",
        "Reports"
    ]
};


function Navigation({
                        role,
                        page,
                        navigate,
                        onHome,
                        unreadCount
                    }) {
    const profile = role === "lecturer"
        ? lecturerProfile
        : studentProfile;

    return (
        <header className="portal-header">
            <div className="portal-header-inner">
                <button
                    className="portal-brand"
                    onClick={onHome}
                    aria-label="Return to homepage"
                >
                    <div className="brand-icon">
                        <ScanFace size={23} />
                    </div>

                    UniAttend
                </button>

                <nav className="portal-nav" aria-label="Main navigation">
                    {navigation[role].map(item => {
                        const active =
                            page === item ||
                            (
                                page === "Take Attendance" &&
                                item === "Attendance"
                            );

                        return (
                            <button
                                key={item}
                                className={active ? "active" : ""}
                                aria-current={active ? "page" : undefined}
                                onClick={() => navigate(item)}
                            >
                                {item}

                                {item === "Notifications" &&
                                    unreadCount > 0 && (
                                        <span className="nav-unread-count">
                                            {unreadCount}
                                        </span>
                                    )}
                            </button>
                        );
                    })}
                </nav>

                <div className="portal-user-controls">
                    <button
                        className="switch-portal"
                        onClick={onHome}
                        aria-label="Switch portal"
                    >
                        <ArrowLeftRight size={17} />
                        <span>Switch portal</span>
                    </button>

                    <div className="portal-profile">
                        <div className="avatar">
                            {profile.initials}
                        </div>

                        <div className="profile-text">
                            <strong>{profile.name}</strong>

                            <span>
                                {role === "lecturer"
                                    ? "Lecturer"
                                    : "Student"}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </header>
    );
}


export default function App() {
    const [role, setRole] = useState(null);
    const [page, setPage] = useState("Overview");
    const [target, setTarget] = useState(null);

    const [clock, setClock] = useState(
        () => getCampusClock()
    );

    const [storedSessions, setStoredSessions] = useState(
        () => addScheduledSessions(
            loadSessions(),
            getCampusClock()
        )
    );

    const [notifications, setNotifications] = useState(
        loadNotifications
    );

    const [storageError, setStorageError] = useState(false);


    useEffect(() => {
        const timer = setInterval(() => {
            setClock(getCampusClock());
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        setStoredSessions(previous =>
            addScheduledSessions(previous, clock)
        );
    }, [clock.dateKey]);

    useEffect(() => {
        const savedSessions = saveData(
            SESSION_KEY,
            storedSessions
        );

        const savedNotifications = saveData(
            NOTIFICATION_KEY,
            notifications
        );

        setStorageError(
            !savedSessions || !savedNotifications
        );
    }, [storedSessions, notifications]);


    const isLecturer = role === "lecturer";

    const courses = isLecturer
        ? coursesData.filter(course =>
            lecturerProfile.courses.includes(course.code)
        )
        : coursesData;

    const courseCodes = courses.map(course => course.code);

    const sessions = storedSessions.filter(
        item => courseCodes.includes(item.code)
    );

    const schedule = sessions;

    const startedSessions = sessions.filter(
        item => hasSessionStarted(item, clock)
    );

    const completedSessions = sessions.filter(
        item => isSessionEnded(item, clock)
    );

    const studentNotifications = notifications.filter(
        item => coursesData.some(
            course => course.code === item.course
        )
    );

    const lecturerAnnouncements = notifications.filter(
        item =>
            item.postedBy === lecturerProfile.name &&
            lecturerProfile.courses.includes(item.course)
    );

    const unreadCount = studentNotifications.filter(
        item => !item.read
    ).length;


    // ========================================
    // NAVIGATION
    // ========================================

    function navigate(nextPage, nextTarget = null) {
        if (
            role === "student" &&
            nextPage === "Notifications" &&
            nextTarget
        ) {
            markNotificationRead(nextTarget);
        }

        setPage(nextPage);
        setTarget(nextTarget);
        window.scrollTo(0, 0);
    }

    function enterPortal(nextRole) {
        setRole(nextRole);
        navigate("Overview");
    }

    function returnHome() {
        setRole(null);
        navigate("Overview");
    }

    function openCourseAttendance(code, sessionId) {
        if (role === "student") {
            navigate("Attendance", code);
            return;
        }

        const session = sessions.find(
            item => item.id === sessionId
        );

        if (session && !hasSessionStarted(session, clock)) {
            navigate("Class Management", session.id);
            return;
        }

        const latest = session ?? sortSessions(
            startedSessions.filter(item => item.code === code)
        )[0];

        navigate("Attendance", latest?.id ?? null);
    }


    // ========================================
    // CREATE OR EDIT SCHEDULED CLASS
    // ========================================

    function saveClass(data, editingId = null) {
        const now = getCampusClock();

        if (
            role !== "lecturer" ||
            !lecturerProfile.courses.includes(data.code)
        ) {
            return "You cannot manage this course.";
        }

        const previousSession = storedSessions.find(
            item => item.id === editingId
        );

        if (editingId && !previousSession) {
            return "This class no longer exists.";
        }

        if (
            previousSession &&
            (
                !lecturerProfile.courses.includes(
                    previousSession.code
                ) ||
                isSessionEnded(previousSession, now)
            )
        ) {
            return "Completed classes cannot be rescheduled.";
        }

        if (
            previousSession &&
            hasSessionStarted(previousSession, now)
        ) {
            const fixedFields = [
                "code",
                "date",
                "start",
                "end",
                "location"
            ];

            const changed = fixedFields.some(
                key => data[key] !== previousSession[key]
            );

            if (changed) {
                return "Only attendance settings can be changed after class begins.";
            }

        } else if (
            data.date < now.dateKey ||
            (
                data.date === now.dateKey &&
                hasSessionStarted(data, now)
            )
        ) {
            return "Schedule new or rescheduled classes in the future.";
        }

        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
            !Number.isFinite(Date.parse(data.date))
        ) {
            return "Select a valid class date.";
        }

        // Include recurring classes for the selected date
        // when checking timetable conflicts.
        const base = addScheduledSessions(
            storedSessions,
            { ...now, dateKey: data.date },
            1
        );

        const validationError = validateClass(
            data,
            base,
            editingId
        );

        if (validationError) return validationError;

        const config = { ...data.attendance };

        if (config.method === "Facial recognition + location") {
            if (
                config.latitude === "" ||
                config.longitude === "" ||
                !Number.isFinite(Number(config.latitude)) ||
                !Number.isFinite(Number(config.longitude)) ||
                Math.abs(Number(config.latitude)) > 90 ||
                Math.abs(Number(config.longitude)) > 180 ||
                !Number.isInteger(Number(config.radius)) ||
                Number(config.radius) <= 0
            ) {
                return "Enter valid coordinates and a permitted radius.";
            }

            config.latitude = Number(config.latitude);
            config.longitude = Number(config.longitude);
            config.radius = Number(config.radius);
        } else {
            config.latitude = null;
            config.longitude = null;
            config.radius = null;
        }

        const updated = {
            ...previousSession,
            ...data,

            location: data.location.trim(),
            attendance: config,

            id: previousSession?.id ??
                (
                    globalThis.crypto?.randomUUID?.() ??
                    `class-${Date.now()}`
                ),

            records: previousSession?.records ??
                createRecords(),

            updatedAt: new Date().toISOString()
        };

        setStoredSessions(
            editingId
                ? base.map(item =>
                    item.id === editingId ? updated : item
                )
                : [...base, updated]
        );

        return null;
    }


    // ========================================
    // LECTURER ATTENDANCE MARKING
    // ========================================

    function updateAttendance(sessionId, matric, status) {
        const now = getCampusClock();

        const session = storedSessions.find(
            item => item.id === sessionId
        );

        if (
            role !== "lecturer" ||
            !session ||
            !hasSessionStarted(session, now) ||
            !lecturerProfile.courses.includes(session.code) ||
            !ATTENDANCE_STATUSES.includes(status) ||
            !session.records.some(item => item.matric === matric)
        ) {
            return false;
        }

        setStoredSessions(previous =>
            previous.map(item =>
                item.id === sessionId
                    ? {
                        ...item,

                        records: item.records.map(student =>
                            student.matric === matric
                                ? {
                                    ...student,
                                    status,
                                    updatedBy: lecturerProfile.name,
                                    updatedAt: new Date().toISOString()
                                }
                                : student
                        )
                    }
                    : item
            )
        );

        return true;
    }


    // ========================================
    // MANUAL VERIFICATION REQUEST
    // ========================================

    function requestManualReview(sessionId) {
        const now = getCampusClock();

        const session = storedSessions.find(
            item => item.id === sessionId
        );

        if (
            role !== "student" ||
            !session ||
            !courseCodes.includes(session.code) ||
            !canTakeAttendance(session, now) ||
            session.attendance.method !== "Manual verification"
        ) {
            return false;
        }

        setStoredSessions(previous =>
            previous.map(item => {
                if (
                    item.id !== sessionId ||
                    !canTakeAttendance(item, now) ||
                    item.attendance.method !== "Manual verification"
                ) {
                    return item;
                }

                return {
                    ...item,

                    records: item.records.map(student =>
                        student.matric === studentProfile.matric
                            ? {
                                ...student,
                                status: "Pending Review",
                                requestedAt: new Date().toISOString()
                            }
                            : student
                    )
                };
            })
        );

        return true;
    }


    // ========================================
    // PUBLISH OR EDIT ANNOUNCEMENTS
    // ========================================

    function saveAnnouncement(data, editingId = null) {
        if (
            role !== "lecturer" ||
            !lecturerProfile.courses.includes(data.course) ||
            !data.title.trim() ||
            !data.message.trim()
        ) {
            return false;
        }

        const existing = notifications.find(
            item => item.id === editingId
        );

        if (
            editingId &&
            (
                !existing ||
                existing.postedBy !== lecturerProfile.name ||
                !lecturerProfile.courses.includes(existing.course)
            )
        ) {
            return false;
        }

        const now = new Date().toISOString();

        const announcement = {
            ...existing,
            ...data,

            id: existing?.id ??
                (
                    globalThis.crypto?.randomUUID?.() ??
                    `announcement-${Date.now()}`
                ),

            postedBy: lecturerProfile.name,

            createdAt: existing?.createdAt ?? now,
            updatedAt: editingId ? now : null,

            title: data.title.trim(),
            message: data.message.trim(),

            read: false
        };

        setNotifications(previous => [
            announcement,
            ...previous.filter(item =>
                item.id !== announcement.id
            )
        ]);

        return true;
    }

    function markNotificationRead(id) {
        setNotifications(previous =>
            previous.map(item =>
                item.id === id
                    ? { ...item, read: true }
                    : item
            )
        );
    }

    function markAllNotificationsRead() {
        const ids = new Set(
            studentNotifications.map(item => item.id)
        );

        setNotifications(previous =>
            previous.map(item =>
                ids.has(item.id)
                    ? { ...item, read: true }
                    : item
            )
        );
    }


    // ========================================
    // PAGE ROUTING
    // ========================================

    function renderPage() {
        if (page === "Timetable") {
            return (
                <Timetable
                    schedule={schedule}
                    clock={clock}
                    role={role}
                    onOpenAttendance={openCourseAttendance}
                />
            );
        }

        if (isLecturer) {
            switch (page) {
                case "Class Management":
                    return (
                        <ClassManagement
                            courses={courses}
                            sessions={sessions}
                            clock={clock}
                            initialId={target}
                            onSave={saveClass}
                            onOpenAttendance={id =>
                                navigate("Attendance", id)
                            }
                        />
                    );

                case "Attendance":
                    return (
                        <LecturerAttendance
                            sessions={startedSessions}
                            clock={clock}
                            initialId={target}
                            onUpdateAttendance={updateAttendance}
                        />
                    );

                case "Announcements":
                    return (
                        <LecturerAnnouncements
                            courses={courses}
                            announcements={lecturerAnnouncements}
                            onSave={saveAnnouncement}
                        />
                    );

                case "Reports":
                    return (
                        <LecturerReports
                            sessions={completedSessions}
                            clock={clock}
                        />
                    );

                default:
                    return (
                        <LecturerDashboard
                            courses={courses}
                            schedule={schedule}
                            sessions={startedSessions}
                            clock={clock}
                            navigate={navigate}
                        />
                    );
            }
        }

        switch (page) {
            case "Attendance":
                return (
                    <StudentAttendance
                        courses={courses}
                        sessions={startedSessions}
                        selectedCode={target}
                        clock={clock}
                        navigate={navigate}
                    />
                );

            case "Notifications":
                return (
                    <StudentNotifications
                        notifications={studentNotifications}
                        initialId={target}
                        onRead={markNotificationRead}
                        onReadAll={markAllNotificationsRead}
                    />
                );

            case "Take Attendance": {
                const session = sessions.find(
                    item => item.id === target
                );

                return (
                    <TakeAttendance
                        session={session}
                        clock={clock}
                        onRequestReview={requestManualReview}
                        onBack={() =>
                            navigate(
                                "Attendance",
                                session?.code ?? null
                            )
                        }
                    />
                );
            }

            default:
                return (
                    <StudentDashboard
                        courses={courses}
                        schedule={schedule}
                        sessions={startedSessions}
                        notifications={studentNotifications}
                        clock={clock}
                        navigate={navigate}
                    />
                );
        }
    }


    if (!role) {
        return <Home onEnter={enterPortal} />;
    }

    return (
        <div className="app">
            <Navigation
                role={role}
                page={page}
                navigate={navigate}
                onHome={returnHome}
                unreadCount={unreadCount}
            />

            <main
                className="workspace"
                key={`${role}-${page}-${target ?? ""}`}
            >
                {storageError && (
                    <div className="warning-box" role="alert">
                        Browser storage is unavailable.
                        Changes may not be preserved after refreshing.
                    </div>
                )}

                {renderPage()}
            </main>

            <footer className="app-footer">
                © {new Date().getFullYear()} UniAttend
            </footer>
        </div>
    );
}