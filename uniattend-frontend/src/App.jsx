import { useEffect, useRef, useState } from "react";
import { ScanFace, LogOut } from "lucide-react";
import {
    EmailAuthProvider,
    confirmPasswordReset,
    createUserWithEmailAndPassword,
    deleteUser,
    onAuthStateChanged,
    reauthenticateWithCredential,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    signOut,
    updateEmail,
    updatePassword,
    updateProfile,
    verifyPasswordResetCode
} from "firebase/auth";
import {
    doc,
    getDoc,
    onSnapshot,
    setDoc,
    updateDoc
} from "firebase/firestore";

import {
    DEFAULT_SEMESTER,
    initialSemesters,
    studentProfile,
    lecturerProfile,
    createRecords,
    ATTENDANCE_STATUSES,
    initialAccounts
} from "./data/portalData";

import {
    ALL_DAYS,
    ATTENDANCE_METHODS,
    COURSE_ACCENTS,
    SLOT_FREQUENCIES,
    addDays,
    formatDate,
    formatTime,
    getCampusClock,
    getCourseSemester,
    getCurrentSemester,
    getEffectiveCourseSemesterName,
    getFirstWeekdayOnOrAfter,
    getInitials,
    getSlotDatesInSemester,
    getSlotIdFromSession,
    getWeekday,
    getWeekStart,
    loadTheme,
    saveData,
    addScheduledSessions,
    canTakeAttendance,
    hasSessionStarted,
    isSessionEnded,
    validateClass,
    validateTimetableSlot,
    sortSessions,
    setCourseCatalog,
    THEME_KEY
} from "./utils/portal";
import { auth, db } from "./firebase";
import useFirestoreCollection from "./hooks/useFirestoreCollection";

import Home from "./pages/Home";
import AuthPage from "./pages/AuthPage";
import AdminMain from "./pages/AdminMain";
import AdminCourse from "./pages/AdminCourse";
import AdminClass from "./pages/AdminClass";
import AdminEnrollment from "./pages/AdminEnrollment";
import AccountSettings from "./pages/AccountSettings";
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
        "Notifications",
        "Settings"
    ],

    lecturer: [
        "Overview",
        "Timetable",
        "Class Management",
        "Attendance",
        "Announcements",
        "Reports",
        "Settings"
    ],

    admin: [
        "Overview",
        "Courses",
        "Class Slots",
        "Enrollments",
        "Settings"
    ]
};


function Navigation({
                        role,
                        user,
                        page,
                        navigate,
                        onLogout,
                        unreadCount,
                        pendingRequestCount = 0
                    }) {
    const roleLabel = role === "admin"
        ? "Administrator"
        : role === "lecturer"
            ? "Lecturer"
            : "Student";

    return (
        <header className="portal-header">
            <div className="portal-header-inner">
                <button
                    className="portal-brand"
                    onClick={() => navigate("Overview")}
                    aria-label="Go to overview"
                >
                    <div className="brand-icon">
                        <ScanFace size={23} />
                    </div>

                    UniAttend
                </button>

                <nav className="portal-nav" aria-label="Main navigation">
                    {(navigation[role] ?? []).map(item => {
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

                                {item === "Class Slots" &&
                                    pendingRequestCount > 0 && (
                                        <span className="nav-unread-count">
                                            {pendingRequestCount}
                                        </span>
                                    )}
                            </button>
                        );
                    })}
                </nav>

                <div className="portal-user-controls">
                    <button
                        className="switch-portal"
                        onClick={onLogout}
                        aria-label="Sign out"
                    >
                        <LogOut size={17} />
                        <span>Sign out</span>
                    </button>

                    <button
                        type="button"
                        className="portal-profile portal-profile-button"
                        onClick={() => navigate("Settings")}
                        aria-label="Open account settings"
                        title="Account settings"
                    >
                        <div className="avatar">
                            {getInitials(user.name)}
                        </div>

                        <div className="profile-text">
                            <strong>{user.name}</strong>

                            <span>{roleLabel}</span>
                        </div>
                    </button>
                </div>
            </div>
        </header>
    );
}


export default function App() {
    const [currentUser, setCurrentUser] = useState(null);
    const registrationInProgress = useRef(false);
    const [authLoading, setAuthLoading] = useState(true);
    const [authError, setAuthError] = useState("");
    const [theme, setTheme] = useState(loadTheme);
    const [resetCode, setResetCode] = useState(() => {
        if (typeof window === "undefined") return "";
        const params = new URLSearchParams(window.location.search);
        return params.get("mode") === "resetPassword"
            ? (params.get("oobCode") ?? "")
            : "";
    });
    const [authOpen, setAuthOpen] = useState(() => {
        if (typeof window === "undefined") return false;
        const params = new URLSearchParams(window.location.search);
        return (
            params.get("mode") === "resetPassword" &&
            Boolean(params.get("oobCode"))
        );
    });
    const [preferredRole, setPreferredRole] = useState("student");
    const [page, setPage] = useState("Overview");
    const [target, setTarget] = useState(null);

    const [clock, setClock] = useState(
        () => getCampusClock()
    );

    const semesterCollection = useFirestoreCollection(
        "semesters",
        Boolean(currentUser)
    );
    const courseCollection = useFirestoreCollection(
        "courses",
        Boolean(currentUser)
    );
    const timetableCollection = useFirestoreCollection(
        "timetable",
        Boolean(currentUser)
    );
    const sessionCollection = useFirestoreCollection(
        "sessions",
        Boolean(currentUser)
    );
    const notificationCollection = useFirestoreCollection(
        "notifications",
        Boolean(currentUser)
    );
    const userCollection = useFirestoreCollection(
        "users",
        currentUser?.role === "admin"
    );
    const enrollmentCollection = useFirestoreCollection(
        "enrollments",
        currentUser?.role === "admin"
    );
    const slotRequestCollection = useFirestoreCollection(
        "slotRequests",
        currentUser?.role === "admin" || currentUser?.role === "lecturer"
    );

    const semestersFromFirestore = semesterCollection.items;
    const setSemesters = semesterCollection.setItems;
    const effectiveSemesters = semestersFromFirestore.length
        ? semestersFromFirestore
        : initialSemesters;
    const coursesDataFromFirestore = courseCollection.items;
    const setCourses = courseCollection.setItems;
    const timetableDataFromFirestore = timetableCollection.items;
    const setTimetable = timetableCollection.setItems;
    const storedSessions = sessionCollection.items;
    const setStoredSessions = sessionCollection.setItems;
    const notifications = notificationCollection.items;
    const setNotifications = notificationCollection.setItems;
    const accounts = userCollection.items;
    const setAccounts = userCollection.setItems;
    const enrollments = enrollmentCollection.items;
    const setEnrollments = enrollmentCollection.setItems;
    const slotRequests = slotRequestCollection.items;
    const setSlotRequests = slotRequestCollection.setItems;

    const [studentEnrollment, setStudentEnrollment] = useState(null);
    const [storageError, setStorageError] = useState(false);

    useEffect(() => onAuthStateChanged(auth, async authUser => {
        if (!authUser) {
            setCurrentUser(null);
            setAuthLoading(false);
            return;
        }

        if (registrationInProgress.current) {
            return;
        }

        setAuthError("");

        try {
            const profileSnapshot = await getDoc(
                doc(db, "users", authUser.uid)
            );

            if (!profileSnapshot.exists()) {
                if (registrationInProgress.current) return;
                throw new Error(
                    "This login exists in Firebase Authentication but has no Firestore user profile. Deploy the Firestore rules, remove this incomplete Auth user, then sign up again."
                );
            }

            const profile = {
                ...profileSnapshot.data(),
                id: authUser.uid,
                email: authUser.email ?? profileSnapshot.data().email
            };

            if (profile.status !== "Active") {
                await signOut(auth);
                throw new Error(
                    "This account has been suspended. Please contact an administrator."
                );
            }

            setCurrentUser(profile);
            setAuthOpen(false);
        } catch (error) {
            if (registrationInProgress.current) return;
            setAuthError(error.message);
            setCurrentUser(null);
            setAuthOpen(true);
        } finally {
            setAuthLoading(false);
        }
    }), []);


    useEffect(() => {
        const timer = setInterval(() => {
            setClock(getCampusClock());
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!currentUser?.id) return undefined;

        return onSnapshot(
            doc(db, "users", currentUser.id),
            snapshot => {
                if (!snapshot.exists()) return;
                const data = snapshot.data();

                if (data.status !== "Active") {
                    signOut(auth).catch(() => {});
                    setCurrentUser(null);
                    setAuthError(
                        "This account has been suspended. Please contact an administrator."
                    );
                    setAuthOpen(true);
                    return;
                }

                setCurrentUser(prev =>
                    prev
                        ? {
                            ...prev,
                            ...data,
                            id: snapshot.id,
                            email: auth.currentUser?.email ?? data.email
                        }
                        : prev
                );
            },
            () => {}
        );
    }, [currentUser?.id]);

    useEffect(() => {
        if (currentUser?.role !== "student" || !currentUser?.idNumber) {
            setStudentEnrollment(null);
            return undefined;
        }

        const normalizedMatric = currentUser.idNumber.trim().toUpperCase();

        return onSnapshot(
            doc(db, "enrollments", normalizedMatric),
            snapshot => {
                if (!snapshot.exists()) {
                    setStudentEnrollment({ exists: false, courses: [] });
                    return;
                }

                const nextCourses = Array.isArray(snapshot.data().courses)
                    ? snapshot.data().courses
                    : [];

                setStudentEnrollment({
                    exists: true,
                    courses: nextCourses
                });

                if (
                    JSON.stringify(currentUser.courses ?? []) !==
                    JSON.stringify(nextCourses)
                ) {
                    updateDoc(doc(db, "users", currentUser.id), {
                        courses: nextCourses
                    }).catch(() => {});
                }
            },
            () => {
                setStudentEnrollment(null);
            }
        );
    }, [currentUser?.id, currentUser?.role, currentUser?.idNumber]);

    useEffect(() => {
        if (
            currentUser?.role === "admin" &&
            semesterCollection.ready &&
            !semesterCollection.error &&
            semestersFromFirestore.length === 0
        ) {
            setSemesters(initialSemesters);
        }
    }, [
        currentUser?.role,
        semesterCollection.ready,
        semesterCollection.error,
        semestersFromFirestore.length,
        setSemesters
    ]);

    useEffect(() => {
        if (
            !courseCollection.ready ||
            !semesterCollection.ready ||
            !timetableCollection.ready ||
            !sessionCollection.ready
        ) {
            return;
        }

        setStoredSessions(previous =>
            addScheduledSessions(
                previous,
                clock,
                timetableDataFromFirestore,
                coursesDataFromFirestore,
                effectiveSemesters,
                { pruneInvalidUnstarted: currentUser?.role === "admin" }
            )
        );
    }, [
        clock.dateKey,
        currentUser?.role,
        courseCollection.ready,
        coursesDataFromFirestore,
        semesterCollection.ready,
        effectiveSemesters,
        timetableCollection.ready,
        timetableDataFromFirestore,
        sessionCollection.ready,
        setStoredSessions
    ]);

    useEffect(() => {
        const media = window.matchMedia("(prefers-color-scheme: dark)");

        function applyTheme() {
            const resolved =
                theme === "system"
                    ? (media.matches ? "dark" : "light")
                    : theme;

            document.documentElement.dataset.theme = resolved;
            document.documentElement.style.colorScheme = resolved;
        }

        applyTheme();
        media.addEventListener("change", applyTheme);
        return () => media.removeEventListener("change", applyTheme);
    }, [theme]);

    useEffect(() => {
        const savedTheme = saveData(
            THEME_KEY,
            theme
        );

        setStorageError(!savedTheme);
    }, [theme]);

    const role = currentUser?.role ?? null;
    const isLecturer = role === "lecturer";
    const isAdmin = role === "admin";

    const allCourses = coursesDataFromFirestore;

    const lecturerAssignedCodes = isLecturer
        ? [
            ...new Set([
                ...(Array.isArray(currentUser.courses)
                    ? currentUser.courses
                    : []),
                ...allCourses
                    .filter(
                        course =>
                            (course.lecturerId &&
                                course.lecturerId === currentUser.id) ||
                            (!course.lecturerId &&
                                course.lecturer === currentUser.name)
                    )
                    .map(course => course.code)
            ])
        ]
        : lecturerProfile.courses;

    const studentEnrolledCodes = role === "student"
        ? (studentEnrollment?.exists
            ? studentEnrollment.courses
            : Array.isArray(currentUser.courses)
                ? currentUser.courses
                : allCourses.map(course => course.code))
        : [];

    const activeStudent = role === "student"
        ? {
            name: currentUser.name,
            displayName: currentUser.name,
            initials: getInitials(currentUser.name),
            matric: currentUser.idNumber
        }
        : studentProfile;

    const activeLecturer = role === "lecturer"
        ? {
            name: currentUser.name,
            initials: getInitials(currentUser.name),
            courses: lecturerAssignedCodes
        }
        : lecturerProfile;

    const courses = isLecturer
        ? allCourses.filter(course =>
            activeLecturer.courses.includes(course.code)
        )
        : role === "student"
            ? allCourses.filter(course =>
                studentEnrolledCodes.includes(course.code)
            )
            : allCourses;

    setCourseCatalog(allCourses);

    const courseCodes = courses.map(course => course.code);
    const courseCodesKey = courseCodes.join(",");

    const sessions = storedSessions.filter(item => {
        if (!courseCodes.includes(item.code)) {
            return false;
        }

        const course = allCourses.find(c => c.code === item.code);
        const sem = getCourseSemester(
            course,
            effectiveSemesters,
            clock.dateKey
        );

        if (!sem) return true;
        return item.date >= sem.startDate && item.date <= sem.endDate;
    });

    const schedule = sessions;

    const startedSessions = sessions.filter(
        item => hasSessionStarted(item, clock)
    );

    const completedSessions = sessions.filter(
        item => isSessionEnded(item, clock)
    );

    const studentNotifications = notifications.filter(
        item => courseCodes.includes(item.course)
    );

    const lecturerAnnouncements = notifications.filter(
        item =>
            item.postedBy === activeLecturer.name &&
            activeLecturer.courses.includes(item.course)
    );

    const unreadCount = studentNotifications.filter(
        item => !item.read
    ).length;

    const pendingRequestCount = isAdmin
        ? slotRequests.filter(item => item.status === "Pending").length
        : 0;

    const lecturerRequests = isLecturer
        ? slotRequests.filter(item => item.lecturerId === currentUser.id)
        : [];

    const firestoreError = [
        ["semesters", semesterCollection.error],
        ["courses", courseCollection.error],
        ["timetable", timetableCollection.error],
        ["sessions", sessionCollection.error],
        ["notifications", notificationCollection.error],
        ["users", userCollection.error],
        ["enrollments", enrollmentCollection.error],
        ["slotRequests", slotRequestCollection.error]
    ].find(([, error]) => error);

    useEffect(() => {
        if (
            currentUser?.role !== "student" ||
            !sessionCollection.ready ||
            !courseCodes.length
        ) {
            return;
        }

        const enrolledSet = new Set(courseCodes);
        const now = getCampusClock();

        setStoredSessions(previous => {
            let changed = false;
            const next = previous.map(session => {
                if (
                    !enrolledSet.has(session.code) ||
                    isSessionEnded(session, now) ||
                    session.records.some(
                        record => record.matric === currentUser.idNumber
                    )
                ) {
                    return session;
                }

                changed = true;
                return {
                    ...session,
                    records: [
                        ...session.records,
                        {
                            matric: currentUser.idNumber,
                            name: currentUser.name,
                            status: "Not marked"
                        }
                    ]
                };
            });

            return changed ? next : previous;
        });
    }, [
        currentUser?.id,
        currentUser?.idNumber,
        currentUser?.name,
        currentUser?.role,
        courseCodesKey,
        sessionCollection.ready,
        setStoredSessions
    ]);


    // ========================================
    // AUTHENTICATION & NAVIGATION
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

    function openAuth(nextRole = "student") {
        if (nextRole === "student" || nextRole === "lecturer") {
            setPreferredRole(nextRole);
        }

        setAuthOpen(true);
        window.scrollTo(0, 0);
    }

    async function handleLogin({ email, password }) {
        const credential = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );
        let profileSnapshot;

        try {
            profileSnapshot = await getDoc(
                doc(db, "users", credential.user.uid)
            );
        } catch (error) {
            if (error.code === "permission-denied") {
                await signOut(auth);
                throw new Error(
                    "Firestore denied access to your user profile. Deploy the project's firestore.rules and try again."
                );
            }
            throw error;
        }

        if (!profileSnapshot.exists()) {
            await signOut(auth);
            throw new Error(
                "This login exists in Firebase Authentication but has no Firestore user profile. Deploy the Firestore rules, remove this incomplete Auth user, then sign up again."
            );
        }

        const user = {
            ...profileSnapshot.data(),
            id: credential.user.uid,
            email: credential.user.email
        };

        if (user.status !== "Active") {
            await signOut(auth);
            throw new Error(
                "This account has been suspended. Please contact an administrator."
            );
        }

        setCurrentUser(user);
        setAuthError("");
        setAuthOpen(false);
        navigate("Overview");
    }

    async function handleRegister(newUser, password) {
        registrationInProgress.current = true;
        let credential;
        let userToSave;

        try {
            credential = await createUserWithEmailAndPassword(
                auth,
                newUser.email,
                password
            );

            const normalizedIdNumber = newUser.idNumber
                .trim()
                .toUpperCase();

            let assignedCourses = [];
            if (newUser.role === "student") {
                const enrollmentSnapshot = await getDoc(
                    doc(db, "enrollments", normalizedIdNumber)
                );
                if (
                    enrollmentSnapshot.exists() &&
                    Array.isArray(enrollmentSnapshot.data().courses)
                ) {
                    assignedCourses = enrollmentSnapshot.data().courses;
                }
            }

            userToSave = {
                id: credential.user.uid,
                name: newUser.name,
                email: credential.user.email,
                idNumber: normalizedIdNumber,
                role: newUser.role,
                department: newUser.department,
                courses: assignedCourses,
                status: "Active",
                createdAt: newUser.createdAt
            };

            await updateProfile(credential.user, {
                displayName: userToSave.name
            });
            await setDoc(
                doc(db, "users", credential.user.uid),
                userToSave
            );
        } catch (error) {
            let message = error.message;
            if (error.code === "permission-denied") {
                message =
                    "Firestore rejected the user profile. Deploy the project's firestore.rules before signing up.";
            }

            if (credential?.user) {
                try {
                    await deleteUser(credential.user);
                } catch (cleanupError) {
                    await signOut(auth).catch(() => {});
                    throw new Error(
                        `${message} The incomplete Firebase Auth account could not be removed: ${cleanupError.message}`
                    );
                }
            }

            throw new Error(message);
        } finally {
            registrationInProgress.current = false;
        }

        setCurrentUser(userToSave);
        setAuthError("");
        setAuthLoading(false);

        setAuthOpen(false);
        navigate("Overview");
    }

    async function handleLogout() {
        try {
            await signOut(auth);
        } catch (error) {
            setAuthError(error.message);
            return;
        }

        setCurrentUser(null);
        setAuthOpen(true);
        navigate("Overview");
    }

    async function handleResetPassword(email) {
        await sendPasswordResetEmail(auth, email);
    }

    async function handleVerifyResetCode(oobCode) {
        return verifyPasswordResetCode(auth, oobCode);
    }

    async function handleConfirmResetPassword(oobCode, newPassword) {
        await confirmPasswordReset(auth, oobCode, newPassword);
    }

    function clearResetCode() {
        setResetCode("");
        if (typeof window !== "undefined" && window.location.search) {
            const url = new URL(window.location.href);
            url.searchParams.delete("mode");
            url.searchParams.delete("oobCode");
            url.searchParams.delete("apiKey");
            url.searchParams.delete("lang");
            window.history.replaceState({}, "", url.pathname + url.search);
        }
    }

    function toggleAccountStatus(accountId) {
        if (accountId === currentUser?.id) {
            return;
        }

        setAccounts(previous =>
            previous.map(acc =>
                acc.id === accountId
                    ? {
                        ...acc,
                        status: acc.status === "Active"
                            ? "Suspended"
                            : "Active"
                    }
                    : acc
            )
        );
    }

    function saveSemester(form, editingId = null) {
        if (!isAdmin) return "Only administrators can manage semesters.";

        const name = form.name?.trim() ?? "";
        const startDate = form.startDate ?? "";
        const endDate = form.endDate ?? "";

        if (!name || !startDate || !endDate) {
            return "Semester name, start date, and end date are required.";
        }

        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
            !Number.isFinite(Date.parse(`${startDate}T00:00:00Z`)) ||
            !Number.isFinite(Date.parse(`${endDate}T00:00:00Z`))
        ) {
            return "Select valid semester start and end dates.";
        }

        if (startDate > endDate) {
            return "Semester end date must be on or after the start date.";
        }

        const duplicate = effectiveSemesters.some(
            sem =>
                sem.id !== editingId &&
                sem.name.toLowerCase() === name.toLowerCase()
        );
        if (duplicate) {
            return `A semester named "${name}" already exists.`;
        }

        const previousSem = editingId
            ? effectiveSemesters.find(sem => sem.id === editingId)
            : null;

        const slug = name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        const semesterItem = {
            id: editingId ?? `sem-${slug || Date.now()}`,
            name,
            startDate,
            endDate
        };

        const nextSemesters = editingId
            ? effectiveSemesters.map(item =>
                item.id === editingId ? semesterItem : item
            )
            : [...effectiveSemesters, semesterItem];

        setSemesters(nextSemesters);

        let nextCourses = allCourses;
        if (previousSem && previousSem.name !== name) {
            nextCourses = allCourses.map(course =>
                course.semester === previousSem.name
                    ? { ...course, semester: name }
                    : course
            );
            setCourses(nextCourses);

            setEnrollments(previous =>
                previous.map(item =>
                    item.semester === previousSem.name
                        ? { ...item, semester: name }
                        : item
                )
            );
        }

        const now = getCampusClock();
        setStoredSessions(previous =>
            addScheduledSessions(
                previous,
                now,
                timetableDataFromFirestore,
                nextCourses,
                nextSemesters,
                { pruneInvalidUnstarted: true }
            )
        );

        return null;
    }

    function deleteSemester(semesterId) {
        if (!isAdmin) return "Only administrators can delete semesters.";
        if (effectiveSemesters.length <= 1) {
            return "At least one academic semester must remain.";
        }

        const targetSem = effectiveSemesters.find(
            sem => sem.id === semesterId
        );
        if (!targetSem) return null;

        const hasCourses = allCourses.some(
            course =>
                getEffectiveCourseSemesterName(
                    course,
                    effectiveSemesters,
                    clock.dateKey
                ) === targetSem.name
        );

        if (hasCourses) {
            return `Reassign or remove courses in "${targetSem.name}" before deleting this semester.`;
        }

        const nextSemesters = effectiveSemesters.filter(
            sem => sem.id !== semesterId
        );
        setSemesters(nextSemesters);
        return null;
    }

    function saveCourse(form, editingCode = null) {
        if (!isAdmin) return "Only administrators can manage courses.";

        const code = (editingCode ?? form.code).trim().toUpperCase();
        const name = form.name.trim();
        const semester =
            form.semester?.trim() ||
            getCurrentSemester(effectiveSemesters, clock.dateKey)?.name ||
            DEFAULT_SEMESTER;
        const accent = COURSE_ACCENTS.includes(form.accent)
            ? form.accent
            : "purple";

        if (!code || !name) {
            return "Course code and course name are required.";
        }

        if (
            !editingCode &&
            allCourses.some(course => course.code === code)
        ) {
            return `Course ${code} already exists.`;
        }

        const lecturerAcc = form.lecturerId
            ? accounts.find(
                acc =>
                    acc.id === form.lecturerId &&
                    acc.role === "lecturer"
            )
            : null;

        const courseItem = {
            id: code,
            code,
            name,
            semester,
            accent,
            lecturer: lecturerAcc ? lecturerAcc.name : "Unassigned",
            lecturerId: lecturerAcc ? lecturerAcc.id : null
        };

        const nextCourses = editingCode
            ? allCourses.map(item =>
                item.code === editingCode ? courseItem : item
            )
            : [...allCourses, courseItem];

        setCourses(nextCourses);

        if (editingCode) {
            const now = getCampusClock();
            setStoredSessions(previous =>
                addScheduledSessions(
                    previous,
                    now,
                    timetableDataFromFirestore,
                    nextCourses,
                    effectiveSemesters,
                    { pruneInvalidUnstarted: true }
                )
            );
        }

        setAccounts(previous =>
            previous.map(acc => {
                if (acc.role !== "lecturer") return acc;
                const currentList = Array.isArray(acc.courses)
                    ? acc.courses
                    : [];

                if (lecturerAcc && acc.id === lecturerAcc.id) {
                    return currentList.includes(code)
                        ? acc
                        : { ...acc, courses: [...currentList, code] };
                }

                return currentList.includes(code)
                    ? {
                        ...acc,
                        courses: currentList.filter(item => item !== code)
                    }
                    : acc;
            })
        );

        return null;
    }

    function deleteCourse(code) {
        if (!isAdmin) return;

        setCourses(previous =>
            previous.filter(course => course.code !== code)
        );

        setTimetable(previous =>
            previous.filter(slot => slot.code !== code)
        );

        setAccounts(previous =>
            previous.map(acc => {
                if (acc.role !== "lecturer") return acc;
                const currentList = Array.isArray(acc.courses)
                    ? acc.courses
                    : [];
                return currentList.includes(code)
                    ? {
                        ...acc,
                        courses: currentList.filter(item => item !== code)
                    }
                    : acc;
            })
        );
    }

    function assignLecturerCourse(code, lecturerId) {
        if (!isAdmin) return;

        const lecturerAcc = lecturerId
            ? accounts.find(
                acc =>
                    acc.id === lecturerId &&
                    acc.role === "lecturer"
            )
            : null;

        setCourses(previous =>
            previous.map(course =>
                course.code === code
                    ? {
                        ...course,
                        lecturer: lecturerAcc
                            ? lecturerAcc.name
                            : "Unassigned",
                        lecturerId: lecturerAcc ? lecturerAcc.id : null
                    }
                    : course
            )
        );

        setAccounts(previous =>
            previous.map(acc => {
                if (acc.role !== "lecturer") return acc;
                const currentList = Array.isArray(acc.courses)
                    ? acc.courses
                    : [];

                if (lecturerAcc && acc.id === lecturerAcc.id) {
                    return currentList.includes(code)
                        ? acc
                        : { ...acc, courses: [...currentList, code] };
                }

                return currentList.includes(code)
                    ? {
                        ...acc,
                        courses: currentList.filter(item => item !== code)
                    }
                    : acc;
            })
        );
    }

    function setLecturerCourses(lecturerId, selectedCodes) {
        if (!isAdmin) return;

        const lecturerAcc = accounts.find(
            acc => acc.id === lecturerId && acc.role === "lecturer"
        );
        if (!lecturerAcc) return;

        const nextCodes = [...new Set(selectedCodes)];
        const nextSet = new Set(nextCodes);

        setCourses(previous =>
            previous.map(course => {
                if (nextSet.has(course.code)) {
                    return {
                        ...course,
                        lecturer: lecturerAcc.name,
                        lecturerId: lecturerAcc.id
                    };
                }

                const wasAssignedToThisLecturer =
                    (course.lecturerId &&
                        course.lecturerId === lecturerAcc.id) ||
                    (!course.lecturerId &&
                        course.lecturer === lecturerAcc.name);

                if (wasAssignedToThisLecturer) {
                    return {
                        ...course,
                        lecturer: "Unassigned",
                        lecturerId: null
                    };
                }

                return course;
            })
        );

        setAccounts(previous =>
            previous.map(acc => {
                if (acc.role !== "lecturer") return acc;
                if (acc.id === lecturerAcc.id) {
                    return { ...acc, courses: nextCodes };
                }

                const currentList = Array.isArray(acc.courses)
                    ? acc.courses
                    : [];
                const filtered = currentList.filter(
                    code => !nextSet.has(code)
                );
                return filtered.length === currentList.length
                    ? acc
                    : { ...acc, courses: filtered };
            })
        );
    }

    function importEnrollments({
        records,
        semester,
        mode = "merge",
        autoCreateCourses = true
    }) {
        if (!isAdmin || !records?.length) return;

        const nowIso = new Date().toISOString();
        const incomingByMatric = new Map(
            records.map(row => [
                row.matric.trim().toUpperCase(),
                {
                    id: row.matric.trim().toUpperCase(),
                    matric: row.matric.trim().toUpperCase(),
                    courses: [...new Set(row.courses)],
                    semester,
                    updatedAt: nowIso
                }
            ])
        );

        const nextEnrollments =
            mode === "replace"
                ? [...incomingByMatric.values()]
                : [
                    ...enrollments
                        .filter(
                            item => !incomingByMatric.has(item.matric)
                        ),
                    ...incomingByMatric.values()
                ];

        setEnrollments(nextEnrollments);

        if (autoCreateCourses) {
            const existingCodes = new Set(
                allCourses.map(course => course.code)
            );
            const allUploadedCodes = [
                ...new Set(
                    records.flatMap(row => row.courses)
                )
            ];
            const newCourses = allUploadedCodes
                .filter(code => !existingCodes.has(code))
                .map((code, index) => ({
                    id: code,
                    code,
                    name: code,
                    semester:
                        semester ||
                        getCurrentSemester(
                            effectiveSemesters,
                            clock.dateKey
                        )?.name ||
                        DEFAULT_SEMESTER,
                    lecturer: "Unassigned",
                    lecturerId: null,
                    accent: COURSE_ACCENTS[
                        (allCourses.length + index) %
                            COURSE_ACCENTS.length
                    ]
                }));

            if (newCourses.length) {
                setCourses(previous => [...previous, ...newCourses]);
            }
        }

        const finalByMatric = new Map(
            nextEnrollments.map(item => [item.matric, item.courses])
        );

        setAccounts(previous =>
            previous.map(acc => {
                if (acc.role !== "student" || !acc.idNumber) return acc;
                const matric = acc.idNumber.trim().toUpperCase();
                if (!finalByMatric.has(matric)) {
                    return mode === "replace"
                        ? { ...acc, courses: [] }
                        : acc;
                }
                return {
                    ...acc,
                    courses: finalByMatric.get(matric)
                };
            })
        );

        const registeredStudents = accounts.filter(
            acc => acc.role === "student" && acc.idNumber
        );

        if (registeredStudents.length) {
            const now = getCampusClock();
            setStoredSessions(previous =>
                previous.map(session => {
                    if (isSessionEnded(session, now)) return session;

                    let nextRecords = [...session.records];
                    let changed = false;

                    registeredStudents.forEach(student => {
                        const matric = student.idNumber
                            .trim()
                            .toUpperCase();
                        const studentCourses = finalByMatric.has(matric)
                            ? finalByMatric.get(matric)
                            : mode === "replace"
                                ? []
                                : (student.courses ?? []);

                        const isEnrolled = studentCourses.includes(
                            session.code
                        );
                        const existingIdx = nextRecords.findIndex(
                            rec => rec.matric === matric
                        );

                        if (isEnrolled && existingIdx === -1) {
                            nextRecords.push({
                                matric,
                                name: student.name,
                                status: "Not marked"
                            });
                            changed = true;
                        } else if (
                            !isEnrolled &&
                            existingIdx !== -1 &&
                            !hasSessionStarted(session, now) &&
                            nextRecords[existingIdx].status ===
                                "Not marked"
                        ) {
                            nextRecords.splice(existingIdx, 1);
                            changed = true;
                        }
                    });

                    return changed
                        ? { ...session, records: nextRecords }
                        : session;
                })
            );
        }
    }

    function saveSingleEnrollment({
        matric,
        courses: nextCourseList,
        semester,
        autoCreateCourses = true
    }) {
        importEnrollments({
            records: [{ matric, courses: nextCourseList }],
            semester,
            mode: "merge",
            autoCreateCourses
        });
    }

    function deleteEnrollment(matric) {
        if (!isAdmin) return;
        const normalized = matric.trim().toUpperCase();

        setEnrollments(previous =>
            previous.filter(item => item.matric !== normalized)
        );

        setAccounts(previous =>
            previous.map(acc =>
                acc.role === "student" &&
                acc.idNumber?.trim().toUpperCase() === normalized
                    ? { ...acc, courses: [] }
                    : acc
            )
        );
    }

    async function handleUpdateProfile(updatedUser) {
        const normalizedEmail = updatedUser.email.trim().toLowerCase();

        if (
            accounts.some(
                acc =>
                    acc.id !== updatedUser.id &&
                    acc.email.toLowerCase() === normalizedEmail
            )
        ) {
            return "An account with this email already exists.";
        }

        const previousName = currentUser?.name;
        const nextUser = {
            ...updatedUser,
            email: normalizedEmail
        };

        try {
            if (auth.currentUser?.email !== normalizedEmail) {
                await updateEmail(auth.currentUser, normalizedEmail);
            }

            if (auth.currentUser?.displayName !== nextUser.name) {
                await updateProfile(auth.currentUser, {
                    displayName: nextUser.name
                });
            }

            await updateDoc(
                doc(db, "users", nextUser.id),
                {
                    name: nextUser.name,
                    email: normalizedEmail,
                    department: nextUser.department
                }
            );
        } catch (error) {
            return error.message;
        }

        setAccounts(previous =>
            previous.map(acc =>
                acc.id === nextUser.id ? nextUser : acc
            )
        );
        setCurrentUser(nextUser);

        if (previousName && nextUser.name !== previousName) {
            if (nextUser.role === "student") {
                setStoredSessions(previous =>
                    previous.map(session => ({
                        ...session,
                        records: session.records.map(student =>
                            student.matric === nextUser.idNumber
                                ? { ...student, name: nextUser.name }
                                : student
                        )
                    }))
                );
            }

            if (nextUser.role === "lecturer") {
                setNotifications(previous =>
                    previous.map(item =>
                        item.postedBy === previousName &&
                        activeLecturer.courses.includes(item.course)
                            ? { ...item, postedBy: nextUser.name }
                            : item
                    )
                );

                setStoredSessions(previous =>
                    previous.map(session => ({
                        ...session,
                        records: session.records.map(student =>
                            student.updatedBy === previousName
                                ? { ...student, updatedBy: nextUser.name }
                                : student
                        )
                    }))
                );
            }
        }

        return null;
    }

    async function handleChangePassword(currentPassword, nextPassword) {
        try {
            const credential = EmailAuthProvider.credential(
                currentUser.email,
                currentPassword
            );
            await reauthenticateWithCredential(auth.currentUser, credential);
            await updatePassword(auth.currentUser, nextPassword);
            return null;
        } catch (error) {
            if (
                error.code === "auth/invalid-credential" ||
                error.code === "auth/wrong-password"
            ) {
                return "Current password is incorrect.";
            }
            return error.message;
        }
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
    // CLASS SLOTS, ATTENDANCE SETTINGS & CHANGE REQUESTS
    // ========================================

    function normalizeAttendanceWindow(attendance, start, end) {
        const base = attendance ?? {
            enabled: false,
            method: "Facial recognition",
            opens: start,
            closes: end,
            latitude: null,
            longitude: null,
            radius: null
        };

        const validWindow =
            base.opens >= start &&
            base.closes <= end &&
            base.opens < base.closes;

        return {
            ...base,
            opens: validWindow ? base.opens : start,
            closes: validWindow ? base.closes : end
        };
    }

    function saveTimetableSlot(form, editingId = null) {
        if (!isAdmin) {
            return "Only administrators can manage class slots.";
        }

        const code = form.code?.trim().toUpperCase();
        const course = allCourses.find(c => c.code === code);
        const courseSem = getCourseSemester(
            course,
            effectiveSemesters,
            clock.dateKey
        );

        const frequency = SLOT_FREQUENCIES.includes(form.frequency)
            ? form.frequency
            : "weekly";

        const resolvedStartDate =
            form.startDate ||
            (courseSem && form.day
                ? getFirstWeekdayOnOrAfter(courseSem.startDate, form.day)
                : courseSem?.startDate ?? clock.dateKey);

        const resolvedDay = resolvedStartDate
            ? getWeekday(resolvedStartDate)
            : form.day;

        const slotPayload = {
            code,
            frequency,
            startDate: resolvedStartDate,
            day: resolvedDay,
            start: form.start,
            end: form.end,
            location: form.location?.trim() ?? ""
        };

        const validationError = validateTimetableSlot(
            slotPayload,
            timetableDataFromFirestore,
            editingId,
            effectiveSemesters,
            allCourses
        );
        if (validationError) return validationError;

        const slotId =
            editingId != null
                ? String(editingId)
                : `slot-${Date.now()}`;

        const savedSlot = {
            id: editingId != null ? editingId : slotId,
            ...slotPayload
        };

        const nextTimetable =
            editingId != null
                ? timetableDataFromFirestore.map(item =>
                    String(item.id) === slotId ? savedSlot : item
                )
                : [...timetableDataFromFirestore, savedSlot];

        setTimetable(nextTimetable);

        const now = getCampusClock();
        const validNewDates = courseSem
            ? new Set(getSlotDatesInSemester(savedSlot, courseSem))
            : new Set([savedSlot.startDate]);

        setStoredSessions(previous => {
            const updatedExisting =
                editingId != null
                    ? previous.flatMap(session => {
                        if (
                            getSlotIdFromSession(session) !== slotId ||
                            session.customRescheduled ||
                            hasSessionStarted(session, now)
                        ) {
                            return [session];
                        }

                        if (!validNewDates.has(session.date)) {
                            return [];
                        }

                        return [
                            {
                                ...session,
                                code: savedSlot.code,
                                start: savedSlot.start,
                                end: savedSlot.end,
                                location: savedSlot.location,
                                attendance: normalizeAttendanceWindow(
                                    session.attendance,
                                    savedSlot.start,
                                    savedSlot.end
                                )
                            }
                        ];
                    })
                    : previous;

            return addScheduledSessions(
                updatedExisting,
                now,
                nextTimetable,
                allCourses,
                effectiveSemesters,
                { pruneInvalidUnstarted: true }
            );
        });

        return null;
    }

    function deleteTimetableSlot(slotId) {
        if (!isAdmin) return;
        const targetId = String(slotId);
        const now = getCampusClock();

        setTimetable(previous =>
            previous.filter(slot => String(slot.id) !== targetId)
        );

        setStoredSessions(previous =>
            previous.filter(
                session =>
                    !(
                        getSlotIdFromSession(session) === targetId &&
                        !session.customRescheduled &&
                        !hasSessionStarted(session, now)
                    )
            )
        );
    }

    function saveSessionAttendance(sessionId, attendanceData) {
        const now = getCampusClock();
        const validTime = value =>
            /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

        const session = storedSessions.find(
            item => item.id === sessionId
        );

        if (
            role !== "lecturer" ||
            !session ||
            !activeLecturer.courses.includes(session.code)
        ) {
            return "You cannot configure attendance for this class.";
        }

        if (isSessionEnded(session, now)) {
            return "Completed classes cannot be modified.";
        }

        const config = { ...attendanceData };

        if (!validTime(config.opens) || !validTime(config.closes)) {
            return "Enter valid attendance opening and closing times.";
        }

        if (config.opens >= config.closes) {
            return "Attendance closing time must be after opening time.";
        }

        if (
            config.opens < session.start ||
            config.closes > session.end
        ) {
            return "The attendance window must be within the class duration.";
        }

        if (!ATTENDANCE_METHODS.includes(config.method)) {
            return "Select a valid attendance method.";
        }

        if (config.method === "Facial recognition + location") {
            if (
                config.latitude === "" ||
                config.latitude == null ||
                config.longitude === "" ||
                config.longitude == null ||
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

        setStoredSessions(previous =>
            previous.map(item =>
                item.id === sessionId
                    ? {
                        ...item,
                        attendance: config,
                        updatedAt: new Date().toISOString()
                    }
                    : item
            )
        );

        return null;
    }

    function submitSlotRequest(session, requestData) {
        const now = getCampusClock();
        const validTime = value =>
            /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

        if (
            role !== "lecturer" ||
            !session ||
            !activeLecturer.courses.includes(session.code)
        ) {
            return "You cannot request changes for this course.";
        }

        if (hasSessionStarted(session, now)) {
            return "Cannot request a schedule change after class has started.";
        }

        const scope = requestData.scope === "slot" && requestData.slotId
            ? "slot"
            : "session";
        const proposedLocation = requestData.proposedLocation?.trim() ?? "";
        const reason = requestData.reason?.trim() ?? "";
        const proposedStart = requestData.proposedStart;
        const proposedEnd = requestData.proposedEnd;

        if (!proposedLocation || !reason) {
            return "Enter the proposed venue and a reason for the request.";
        }

        if (!validTime(proposedStart) || !validTime(proposedEnd)) {
            return "Enter valid start and end times.";
        }

        if (proposedStart >= proposedEnd) {
            return "Proposed end time must be after start time.";
        }

        const currentDay = getWeekday(session.date);
        const sessionCourse = allCourses.find(
            item => item.code === session.code
        );
        const courseSemester = getCourseSemester(
            sessionCourse,
            effectiveSemesters,
            now.dateKey
        );

        if (scope === "slot") {
            const matchedSlot = timetableDataFromFirestore.find(
                slot => String(slot.id) === String(requestData.slotId)
            );
            if (!matchedSlot) {
                return "The recurring class slot no longer exists.";
            }

            const unchanged =
                requestData.proposedDay === matchedSlot.day &&
                proposedStart === matchedSlot.start &&
                proposedEnd === matchedSlot.end &&
                proposedLocation.toLowerCase() ===
                    matchedSlot.location.trim().toLowerCase();

            if (unchanged) {
                return "Change at least the day, time, or venue before submitting.";
            }

            const proposedSlotStartDate = courseSemester
                ? getFirstWeekdayOnOrAfter(
                    courseSemester.startDate,
                    requestData.proposedDay
                )
                : session.date;

            const slotConflict = validateTimetableSlot(
                {
                    code: session.code,
                    frequency: "weekly",
                    startDate: proposedSlotStartDate,
                    day: requestData.proposedDay,
                    start: proposedStart,
                    end: proposedEnd,
                    location: proposedLocation
                },
                timetableDataFromFirestore,
                matchedSlot.id,
                effectiveSemesters,
                allCourses
            );

            if (slotConflict) return slotConflict;
        } else {
            const proposedDate = requestData.proposedDate;
            if (
                !/^\d{4}-\d{2}-\d{2}$/.test(proposedDate) ||
                !Number.isFinite(Date.parse(proposedDate))
            ) {
                return "Select a valid proposed date.";
            }

            if (
                proposedDate < now.dateKey ||
                (proposedDate === now.dateKey &&
                    hasSessionStarted(
                        { date: proposedDate, start: proposedStart },
                        now
                    ))
            ) {
                return "Proposed date and time must be in the future.";
            }

            if (
                courseSemester &&
                (proposedDate < courseSemester.startDate ||
                    proposedDate > courseSemester.endDate)
            ) {
                return `Proposed date must be within ${courseSemester.name} (${formatDate(
                    courseSemester.startDate
                )} – ${formatDate(courseSemester.endDate)}).`;
            }

            const unchanged =
                proposedDate === session.date &&
                proposedStart === session.start &&
                proposedEnd === session.end &&
                proposedLocation.toLowerCase() ===
                    session.location.trim().toLowerCase();

            if (unchanged) {
                return "Change at least the date, time, or venue before submitting.";
            }

            const base = addScheduledSessions(
                storedSessions,
                now,
                timetableDataFromFirestore,
                allCourses,
                effectiveSemesters
            );

            const classConflict = validateClass(
                {
                    code: session.code,
                    date: proposedDate,
                    start: proposedStart,
                    end: proposedEnd,
                    location: proposedLocation,
                    attendance: {
                        enabled: false,
                        method: "Facial recognition",
                        opens: proposedStart,
                        closes: proposedEnd
                    }
                },
                base,
                session.id
            );

            if (classConflict) return classConflict;
        }

        const newRequest = {
            id:
                globalThis.crypto?.randomUUID?.() ??
                `req-${Date.now()}`,
            course: session.code,
            scope,
            sessionId: session.id,
            slotId: scope === "slot" ? String(requestData.slotId) : null,
            lecturerId: currentUser.id,
            lecturerName: currentUser.name,
            currentDate: session.date,
            currentDay,
            currentStart: session.start,
            currentEnd: session.end,
            currentLocation: session.location,
            proposedDate:
                scope === "session" ? requestData.proposedDate : session.date,
            proposedDay:
                scope === "slot"
                    ? requestData.proposedDay
                    : getWeekday(requestData.proposedDate),
            proposedStart,
            proposedEnd,
            proposedLocation,
            reason,
            status: "Pending",
            adminNote: "",
            createdAt: new Date().toISOString(),
            reviewedAt: null,
            reviewedBy: null
        };

        setSlotRequests(previous => [newRequest, ...previous]);
        return null;
    }

    function cancelSlotRequest(requestId) {
        if (role !== "lecturer") return;
        setSlotRequests(previous =>
            previous.filter(
                item =>
                    !(
                        item.id === requestId &&
                        item.lecturerId === currentUser.id &&
                        item.status === "Pending"
                    )
            )
        );
    }

    function reviewSlotRequest(requestId, decision, adminNote = "") {
        if (!isAdmin) return "Only administrators can review requests.";

        const req = slotRequests.find(item => item.id === requestId);
        if (!req || req.status !== "Pending") {
            return "This request has already been processed.";
        }

        if (decision === "Accepted") {
            const reqCourse = allCourses.find(c => c.code === req.course);
            const reqSem = getCourseSemester(
                reqCourse,
                effectiveSemesters,
                clock.dateKey
            );

            if (req.scope === "slot" && req.slotId) {
                const nextStartDate = reqSem
                    ? getFirstWeekdayOnOrAfter(
                        reqSem.startDate,
                        req.proposedDay
                    )
                    : req.currentDate;

                const slotError = saveTimetableSlot(
                    {
                        code: req.course,
                        frequency: "weekly",
                        startDate: nextStartDate,
                        day: req.proposedDay,
                        start: req.proposedStart,
                        end: req.proposedEnd,
                        location: req.proposedLocation
                    },
                    req.slotId
                );
                if (slotError) return slotError;
            } else {
                const now = getCampusClock();
                const targetSession = storedSessions.find(
                    item => item.id === req.sessionId
                );

                if (!targetSession) {
                    return "The target class session no longer exists.";
                }

                if (
                    reqSem &&
                    (req.proposedDate < reqSem.startDate ||
                        req.proposedDate > reqSem.endDate)
                ) {
                    return `Proposed date falls outside ${reqSem.name} (${formatDate(
                        reqSem.startDate
                    )} – ${formatDate(reqSem.endDate)}).`;
                }

                const base = addScheduledSessions(
                    storedSessions,
                    now,
                    timetableDataFromFirestore,
                    allCourses,
                    effectiveSemesters
                );

                const conflict = validateClass(
                    {
                        code: req.course,
                        date: req.proposedDate,
                        start: req.proposedStart,
                        end: req.proposedEnd,
                        location: req.proposedLocation,
                        attendance: {
                            enabled: false,
                            method: "Facial recognition",
                            opens: req.proposedStart,
                            closes: req.proposedEnd
                        }
                    },
                    base,
                    req.sessionId
                );

                if (conflict) return conflict;

                const updatedSession = {
                    ...targetSession,
                    date: req.proposedDate,
                    start: req.proposedStart,
                    end: req.proposedEnd,
                    location: req.proposedLocation.trim(),
                    customRescheduled: true,
                    attendance: normalizeAttendanceWindow(
                        targetSession.attendance,
                        req.proposedStart,
                        req.proposedEnd
                    ),
                    updatedAt: new Date().toISOString()
                };

                setStoredSessions(
                    base.map(item =>
                        item.id === req.sessionId ? updatedSession : item
                    )
                );
            }

            const venueChanged =
                req.currentLocation.trim().toLowerCase() !==
                req.proposedLocation.trim().toLowerCase();
            const timeChanged =
                req.scope === "slot"
                    ? req.currentDay !== req.proposedDay ||
                      req.currentStart !== req.proposedStart ||
                      req.currentEnd !== req.proposedEnd
                    : req.currentDate !== req.proposedDate ||
                      req.currentStart !== req.proposedStart ||
                      req.currentEnd !== req.proposedEnd;

            const scheduleSummary =
                req.scope === "slot"
                    ? `every ${req.proposedDay}, ${formatTime(req.proposedStart)} – ${formatTime(req.proposedEnd)} at ${req.proposedLocation}`
                    : `${formatDate(req.proposedDate)}, ${formatTime(req.proposedStart)} – ${formatTime(req.proposedEnd)} at ${req.proposedLocation}`;

            const autoNotice = {
                id:
                    globalThis.crypto?.randomUUID?.() ??
                    `announcement-${Date.now()}`,
                course: req.course,
                category: "Class Update",
                updateType:
                    timeChanged ? "Rescheduled class" : venueChanged ? "Venue change" : "Other update",
                title: `${req.course} class schedule update`,
                message: `Your ${req.course} class (${req.scope === "slot" ? "weekly slot" : formatDate(req.currentDate)}) has been updated to ${scheduleSummary}.`,
                postedBy: req.lecturerName,
                createdAt: new Date().toISOString(),
                updatedAt: null,
                read: false
            };

            setNotifications(previous => [autoNotice, ...previous]);
        }

        const nowIso = new Date().toISOString();
        setSlotRequests(previous =>
            previous.map(item =>
                item.id === requestId
                    ? {
                        ...item,
                        status: decision,
                        adminNote,
                        reviewedAt: nowIso,
                        reviewedBy: currentUser.name
                    }
                    : item
            )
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
            !activeLecturer.courses.includes(session.code) ||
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
                                    updatedBy: activeLecturer.name,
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
            !canTakeAttendance(session, now, activeStudent.matric) ||
            session.attendance.method !== "Manual verification"
        ) {
            return false;
        }

        setStoredSessions(previous =>
            previous.map(item => {
                if (
                    item.id !== sessionId ||
                    !canTakeAttendance(item, now, activeStudent.matric) ||
                    item.attendance.method !== "Manual verification"
                ) {
                    return item;
                }

                const hasRecord = item.records.some(
                    student => student.matric === activeStudent.matric
                );

                return {
                    ...item,

                    records: hasRecord
                        ? item.records.map(student =>
                            student.matric === activeStudent.matric
                                ? {
                                    ...student,
                                    status: "Pending Review",
                                    requestedAt: new Date().toISOString()
                                }
                                : student
                        )
                        : [
                            ...item.records,
                            {
                                matric: activeStudent.matric,
                                name: activeStudent.name,
                                status: "Pending Review",
                                requestedAt: new Date().toISOString()
                            }
                        ]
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
            !activeLecturer.courses.includes(data.course) ||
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
                existing.postedBy !== activeLecturer.name ||
                !activeLecturer.courses.includes(existing.course)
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

            postedBy: activeLecturer.name,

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
        if (page === "Settings") {
            return (
                <AccountSettings
                    key={currentUser.id}
                    currentUser={currentUser}
                    theme={theme}
                    onThemeChange={setTheme}
                    onUpdateProfile={handleUpdateProfile}
                    onChangePassword={handleChangePassword}
                    onLogout={handleLogout}
                />
            );
        }

        if (isAdmin) {
            switch (page) {
                case "Courses":
                    return (
                        <AdminCourse
                            courses={allCourses}
                            semesters={effectiveSemesters}
                            clock={clock}
                            accounts={accounts}
                            enrollments={enrollments}
                            timetable={timetableDataFromFirestore}
                            onSaveSemester={saveSemester}
                            onDeleteSemester={deleteSemester}
                            onSaveCourse={saveCourse}
                            onDeleteCourse={deleteCourse}
                            onAssignLecturerCourse={assignLecturerCourse}
                            onSetLecturerCourses={setLecturerCourses}
                            onManageCourseSlots={code =>
                                navigate("Class Slots", code)
                            }
                        />
                    );

                case "Class Slots":
                    return (
                        <AdminClass
                            courses={allCourses}
                            semesters={effectiveSemesters}
                            clock={clock}
                            timetable={timetableDataFromFirestore}
                            requests={slotRequests}
                            initialCourse={target}
                            onSaveSlot={saveTimetableSlot}
                            onDeleteSlot={deleteTimetableSlot}
                            onReviewRequest={reviewSlotRequest}
                        />
                    );

                case "Enrollments":
                    return (
                        <AdminEnrollment
                            enrollments={enrollments}
                            semesters={effectiveSemesters}
                            clock={clock}
                            courses={allCourses}
                            accounts={accounts}
                            onImportEnrollments={importEnrollments}
                            onSaveSingleEnrollment={saveSingleEnrollment}
                            onDeleteEnrollment={deleteEnrollment}
                        />
                    );

                default:
                    return (
                        <AdminMain
                            accounts={accounts}
                            enrollments={enrollments}
                            slotRequests={slotRequests}
                            currentUserId={currentUser.id}
                            courses={allCourses}
                            onToggleStatus={toggleAccountStatus}
                            navigate={navigate}
                        />
                    );
            }
        }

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
                            semesters={effectiveSemesters}
                            sessions={sessions}
                            timetable={timetableDataFromFirestore}
                            requests={lecturerRequests}
                            clock={clock}
                            initialId={target}
                            onSaveAttendance={saveSessionAttendance}
                            onSubmitChangeRequest={submitSlotRequest}
                            onCancelRequest={cancelSlotRequest}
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
                            lecturer={activeLecturer}
                            sessions={completedSessions}
                            clock={clock}
                        />
                    );

                default:
                    return (
                        <LecturerDashboard
                            lecturer={activeLecturer}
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
                        student={activeStudent}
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
                        student={activeStudent}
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
                        student={activeStudent}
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


    if (authLoading) {
        return (
            <div className="app">
                <main className="workspace">
                    <p className="muted">Connecting to Firebase...</p>
                </main>
            </div>
        );
    }

    if (!currentUser) {
        if (authOpen) {
            return (
                <AuthPage
                    accounts={initialAccounts}
                    onLogin={handleLogin}
                    onRegister={handleRegister}
                    onResetPassword={handleResetPassword}
                    onVerifyResetCode={handleVerifyResetCode}
                    onConfirmResetPassword={handleConfirmResetPassword}
                    initialResetCode={resetCode}
                    onClearResetCode={clearResetCode}
                    onBack={() => {
                        clearResetCode();
                        setAuthOpen(false);
                    }}
                    initialRole={preferredRole}
                    authError={authError}
                />
            );
        }

        return (
            <>
                {authError && (
                    <div className="warning-box" role="alert">
                        {authError}
                    </div>
                )}
                <Home onEnter={openAuth} />
            </>
        );
    }

    return (
        <div className="app">
            <Navigation
                role={role}
                user={currentUser}
                page={page}
                navigate={navigate}
                onLogout={handleLogout}
                unreadCount={unreadCount}
                pendingRequestCount={pendingRequestCount}
            />

            <main
                className="workspace"
                key={`${role}-${page}-${target ?? ""}`}
            >
                {firestoreError && (
                    <div className="warning-box" role="alert">
                        Firestore access to {firestoreError[0]} failed.
                        Verify firestore.rules are deployed for this account.
                        {" "}{firestoreError[1].message}
                    </div>
                )}

                {storageError && (
                    <div className="warning-box" role="alert">
                        Browser storage is unavailable.
                        Theme preferences may not be preserved after refreshing.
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