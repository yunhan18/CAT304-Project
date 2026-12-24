import { Router } from "express";
import { FieldValue } from "firebase-admin/firestore";
import { auth, col, db } from "./firebase.js";
import {
    id, lecturerForDate, requireValue, seconds, stamp, text, validId, validateSession,
} from "../Location Verification and Attendance Session Management/attendanceRules.js";

import {
    checkSemester, classCanMove, moveClass, proposedClass, requestDates, reviewScheduleRequest,
} from "../Location Verification and Attendance Session Management/scheduleRequests.js";

import {
    createFaceRepository
} from "../AI Facial Recognition Attendance/faceRepository.js";

export const adminRoutes = Router();

const faceRepository = createFaceRepository(db);

const APPLICATION_FACE_CONSENT_VERSION =
    "face-enrollment-v1";

// ---------- Helpers ----------

// A missing status counts as Active (older profiles).
function isActive(profile) {
    return profile?.status === undefined || profile.status === "Active";
}

function courseCode(value) {
    return validId(text(value, 1, 32, "Course code").toUpperCase());
}

function matricKey(value) {
    return validId(text(value, 1, 64, "Matric number").toUpperCase());
}

const enrollmentCol = () => db.collection("uniattendEnrollments");
const malaysiaToday = () => new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

function isSessionEditable(session, now) {
    return !session.cancelledAt && !session.attendance_opened &&
        now < Math.min(stamp(session.date, session.start), stamp(session.date, session.opens));
}

const withId = (doc) => ({ ...doc.data(), id: doc.id });

// A class that has not been cancelled and has not finished yet.
function upcoming(session, now) {
    return !session.cancelledAt && stamp(session.date, session.end) > now;
}

// Reading the shared "schedule" lock inside a transaction makes concurrent schedule edits
// conflict and retry. Writers must finish with tx.set(lock, { nonce: id() }) to bump it.
async function lockSchedule(tx) {
    const lock = col("locks").doc("schedule");
    await tx.get(lock);
    return lock;
}

// Strict YYYY-MM-DD check that rejects impossible dates such as 2025-02-30.
function dateKey(value, label) {
    const key = text(value, 10, 10, label);
    const date = new Date(key + "T00:00:00Z");
    requireValue(Number.isFinite(+date) && date.toISOString().slice(0, 10) === key, `Invalid ${label}.`);
    return key;
}

// Finds the caller's admin profile: by uid first, then by a pre-provisioned admin document
// matched on uid/email. Admin access comes from the `admin` token claim or role === "admin".
async function resolveAdminProfile(req) {
    const snap = await col("users").doc(req.uid).get();
    let profile = snap.exists ? snap.data() : null;

    if (!profile && req.identity.email) {
        const email = req.identity.email.trim().toLowerCase();
        const adminDocs = await col("users").where("role", "==", "admin").get();
        profile = adminDocs.docs
            .map((doc) => doc.data())
            .find((data) => data.uid === req.uid ||
                (typeof data.email === "string" && data.email.trim().toLowerCase() === email)) ?? null;
    }

    if (profile && !isActive(profile)) {
        return { allowed: false, inactive: true, profile };
    }

    const allowed =
        req.identity.admin === true ||
        (typeof profile?.role === "string" && profile.role.trim().toLowerCase() === "admin");

    return { allowed, inactive: false, profile };
}

// ---------- Access control ----------

// The shared API middleware verifies Firebase ID tokens before these routes run.
// Admins get a minimal state payload here; everyone else falls through to the next router.
adminRoutes.get("/api/state", async (req, res, next) => {
    try {
        const { allowed, inactive, profile } = await resolveAdminProfile(req);
        requireValue(!inactive, "Account is inactive", 403);
        if (!allowed) return next();

        const { uid, name, email } = req.identity;
        res.json({
            user: {
                id: uid,
                name: profile?.name || name || email || "Administrator",
                email: email || profile?.email,
                idNumber: profile?.idNumber || "",
                department: profile?.department || "",
                role: "admin",
            },
            courses: [],
            sessions: [],
            announcements: [],
        });
    } catch (e) {
        next(e);
    }
});

// Gate for every /api/admin/* route below.
adminRoutes.use("/api/admin", async (req, res, next) => {
    try {
        const { allowed, inactive } = await resolveAdminProfile(req);
        requireValue(!inactive, "Account is inactive", 403);
        requireValue(allowed, "Administrator access is required.", 403);
        req.body ??= {};
        next();
    } catch (e) {
        next(e);
    }
});

// ---------- Overview and management data ----------

adminRoutes.get("/api/admin/overview", async (req, res) => {
    const [students, lecturers, courses, sessions] = await Promise.all([
        col("users").where("role", "==", "student").count().get(),
        col("users").where("role", "==", "lecturer").count().get(),
        col("courses").count().get(),
        col("sessions").count().get(),
    ]);

    res.json({
        students: students.data().count,
        lecturers: lecturers.data().count,
        courses: courses.data().count,
        sessions: sessions.data().count,
    });
});

// Everything the admin console needs in one call. Sessions are limited to today onwards.
adminRoutes.get("/api/admin/manage", async (req, res) => {
    const today = malaysiaToday();
    const [users, courses, sessions, semesters, requests, enrollmentDocs] = await Promise.all([
        col("users").get(),
        col("courses").get(),
        col("sessions").where("date", ">=", today).get(),
        col("semesters").get(),
        col("scheduleRequests").get(),
        enrollmentCol().get(),
    ]);

    const semesterList = semesters.docs.map(withId).sort((a, b) => b.startDate.localeCompare(a.startDate));
    const semesterNames = new Map(semesterList.map((s) => [s.id, s.name]));
    const accounts = users.docs.map((doc) => {
        const { name, email, role, idNumber, department, status = "Active" } = doc.data();
        return { id: doc.id, name, email, role, idNumber, department, status };
    });
    const accountById = new Map(accounts.map((account) => [account.id, account]));
    const courseList = courses.docs.map((doc) => {
        const {
            name, lecturer, lecturer_id, lecturer_second_half, lecturer_second_half_id,
            school, semesterId, students,
        } = doc.data();
        return {
            code: doc.id, name, lecturer, lecturer_id, lecturer_second_half,
            lecturer_second_half_id, school, semesterId, students: students ?? [],
        };
    });

    // Combine stored enrollment records (including students awaiting sign-up) with any
    // pre-existing course roster memberships so every enrolled student appears in the table.
    const enrollmentMap = new Map();
    for (const doc of enrollmentDocs.docs) {
        const data = doc.data();
        const matric = (data.matric || doc.id).trim().toUpperCase();
        enrollmentMap.set(matric, {
            matric,
            courses: [...new Set(data.courses ?? [])],
            semester: data.semester || semesterNames.get(data.semesterId) || "",
            semesterId: data.semesterId || "",
        });
    }
    for (const course of courseList) {
        for (const member of course.students) {
            const account = accountById.get(member.student);
            const matric = account?.idNumber?.trim().toUpperCase();
            if (!matric) continue;
            const current = enrollmentMap.get(matric) ?? {
                matric,
                courses: [],
                semester: semesterNames.get(course.semesterId) || "",
                semesterId: course.semesterId || "",
            };
            if (!current.courses.includes(course.code)) current.courses.push(course.code);
            if (!current.semester && course.semesterId) {
                current.semester = semesterNames.get(course.semesterId) || "";
                current.semesterId = course.semesterId;
            }
            enrollmentMap.set(matric, current);
        }
    }
    const enrollments = [...enrollmentMap.values()]
        .map((item) => ({ ...item, courses: [...item.courses].sort() }))
        .sort((a, b) => a.matric.localeCompare(b.matric));

    res.json({
        semesters: semesterList,
        requests: requests.docs.map(withId).sort((a, b) => b.createdAt - a.createdAt),
        accounts,
        courses: courseList,
        enrollments,
        sessions: sessions.docs.map((doc) => {
            const { course, date, start, end, room, cancelledAt } = doc.data();
            return {
                id: doc.id, course, date, start, end, room,
                editable: Boolean(classCanMove(doc.data(), seconds())),
                cancelled: Boolean(cancelledAt),
            };
        }).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    });
});

// ---------- Accounts ----------

// Retrieve student facial registration status
adminRoutes.get(
    "/api/admin/face-profiles",

    async (req, res) => {

        res.set("Cache-Control", "no-store");

        const [students, faceStatuses] = await Promise.all([

            col("users")
                .where("role", "==", "student")
                .select("name", "idNumber", "status")
                .get(),

            faceRepository.listFaceProfileStatuses()

        ]);

        const profiles = students.docs.map(document => {

            const student = document.data();

            let faceStatus = "not-registered";

            if (faceStatuses.has(document.id)) {

                faceStatus =
                    faceStatuses.get(document.id) ===
                        APPLICATION_FACE_CONSENT_VERSION

                        ? "registered"

                        : "legacy";
            }

            return {

                id: document.id,

                name: student.name || "",

                idNumber: student.idNumber || "",

                accountStatus: student.status ?? "Active",

                faceStatus: faceStatus

            };
        });

        profiles.sort(
            (a, b) => a.name.localeCompare(b.name)
        );

        return res.json({

            ok: true,

            students: profiles

        });
    }
);

// Reset a student's registered facial profile
adminRoutes.post(

    "/api/admin/face-profile-reset",

    async (req, res) => {

        res.set("Cache-Control", "no-store");

        requireValue(
            req.is("application/json"),
            "JSON request is required.",
            415
        );

        const body = req.body ?? {};

        const uid = validId(body.uid);

        // Validate explicit reset confirmation
        requireValue(
            body.confirm === true,
            "Facial profile reset must be confirmed.",
            400
        );

        // Validate reset reason
        const reason = text(
            body.reason,
            5,
            500,
            "Reset reason"
        );

        // Prevent targeting the administrator's own account
        requireValue(
            uid !== req.uid,
            "You cannot reset your own account through this function.",
            403
        );

        // Prevent resetting accounts with administrator privileges
        const account = await auth.getUser(uid);

        requireValue(
            account.customClaims?.admin !== true,
            "Administrator profiles cannot be reset here.",
            403
        );

        const studentRef = col("users").doc(uid);

        const faceRef =
            faceRepository.getFaceProfileReference(uid);

        // Delete the facial profile and record the audit action
        await db.runTransaction(async tx => {

            const student = await tx.get(studentRef);

            const profile = await tx.get(faceRef);

            requireValue(
                student.exists &&
                    student.get("role") === "student",
                "Student account not found.",
                404
            );

            requireValue(
                profile.exists,
                "The student has no registered facial profile.",
                409
            );

            // Remove only the facial profile
            tx.delete(faceRef);

            // Record administrator reset action
            tx.set(col("audit").doc(), {

                actor: req.uid,

                action: "admin-face-profile-reset",

                target: uid,

                reason: reason,

                created: seconds()

            });
        });

        return res.json({

            ok: true,

            reset: true,

            message:
                "Facial profile reset successfully."

        });
    }
);

// Suspends or re-activates a student/lecturer. Admins cannot be changed here.
adminRoutes.post("/api/admin/account-status", async (req, res) => {
    const body = req.body ?? {};
    const uid = validId(body.uid);
    const { status } = body;
    requireValue(uid !== req.uid, "You cannot change your own account status.", 403);
    requireValue(["Active", "Suspended"].includes(status), "Invalid account status.");

    const account = await auth.getUser(uid);
    requireValue(account.customClaims?.admin !== true, "Admin access must be managed separately.", 403);

    const ref = col("users").doc(uid);
    await db.runTransaction(async (tx) => {
        const profile = (await tx.get(ref)).data();
        requireValue(profile && ["student", "lecturer"].includes(profile.role), "Profile not found.", 404);
        tx.update(ref, { status });
    });
    res.json({ ok: true });
});

// ---------- Courses ----------

// Creates or edits a course. Each course has a First Half and a Second Half lecturer;
// a missing second lecturer reuses the first.
adminRoutes.post("/api/admin/course", async (req, res) => {
    const body = req.body ?? {};
    const code = courseCode(body.code);
    const name = text(body.name, 1, 150, "Course name");
    const school = text(body.school, 1, 100, "School");
    const { editing } = body;
    const semesterId = body.semesterId ? validId(body.semesterId) : "";
    requireValue(typeof editing === "boolean", "Select whether to create or edit the course.");
    const lecturerId = body.firstLecturerId ? validId(body.firstLecturerId) : "";
    const secondLecturerId = body.secondLecturerId ? validId(body.secondLecturerId) : lecturerId;
    requireValue(!secondLecturerId || lecturerId, "Assign a First Half lecturer before the Second Half lecturer.");

    const ref = col("courses").doc(code);
    await db.runTransaction(async (tx) => {
        const lock = await lockSchedule(tx);
        const course = (await tx.get(ref)).data();
        requireValue(
            editing ? course : !course,
            editing ? "Course not found." : "A course with this code already exists.",
            editing ? 404 : 409,
        );

        // Current assignments; an empty second half means "same as first half".
        const previousFirstId = course?.lecturer_id || "";
        const previousSecondId = course?.lecturer_second_half_id || previousFirstId;

        const lecturerIds = [...new Set([lecturerId, secondLecturerId].filter(Boolean))];
        const lecturerDocs = lecturerIds.length
            ? await tx.getAll(...lecturerIds.map((uid) => col("users").doc(uid)))
            : [];
        const profiles = new Map(lecturerDocs.map((doc) => [doc.id, doc.data()]));
        const lecturer = profiles.get(lecturerId);
        const secondLecturer = profiles.get(secondLecturerId);

        // New picks must be active lecturers in the course's school. An existing assignment is
        // grandfathered in so editing other fields still works after a lecturer is suspended/moved.
        const eligible = (profile, uid, previousId) =>
            profile?.role === "lecturer" && (isActive(profile) || previousId === uid);
        const inSchool = (profile, uid, previousId) =>
            profile.department === school || (course?.school === school && previousId === uid);

        requireValue(!lecturerId || eligible(lecturer, lecturerId, previousFirstId),
            "Select an active First Half lecturer.");
        requireValue(!secondLecturerId || eligible(secondLecturer, secondLecturerId, previousSecondId),
            "Select an active Second Half lecturer.");
        requireValue(!lecturerId || inSchool(lecturer, lecturerId, previousFirstId),
            "The First Half lecturer must belong to the selected school.");
        requireValue(!secondLecturerId || inSchool(secondLecturer, secondLecturerId, previousSecondId),
            "The Second Half lecturer must belong to the selected school.");

        const semester = semesterId ? await tx.get(col("semesters").doc(semesterId)) : null;
        requireValue(!semesterId || semester.exists, "Semester not found.", 404);
        requireValue(secondLecturerId === lecturerId || semesterId,
            "Assign a semester before assigning a separate Second Half lecturer.");

        // Changing lecturers or semester must not strand existing classes.
        const lecturersChanged = previousFirstId !== lecturerId || previousSecondId !== secondLecturerId;
        if (course && (lecturersChanged || (course.semesterId || "") !== semesterId)) {
            const sessions = await tx.get(col("sessions").where("course", "==", code));
            if (lecturersChanged) {
                const now = seconds();
                requireValue(!sessions.docs.some((doc) => upcoming(doc.data(), now)),
                    "Cancel or finish upcoming classes before changing the lecturer.", 409);
            }
            checkSemester(
                semester?.data(),
                sessions.docs.filter((doc) => !doc.get("cancelledAt")).map((doc) => doc.get("date")),
            );
        }

        // When creating a new course, attach any registered active students already pre-enrolled for it.
        let initialStudents = course?.students ?? [];
        if (!course) {
            const preEnrolled = await tx.get(enrollmentCol().where("courses", "array-contains", code));
            if (!preEnrolled.empty) {
                const matrics = new Set(preEnrolled.docs.map((doc) => (doc.get("matric") || doc.id).trim().toUpperCase()));
                const studentDocs = await tx.get(col("users").where("role", "==", "student"));
                initialStudents = studentDocs.docs
                    .filter((doc) => isActive(doc.data()) && matrics.has(doc.get("idNumber")?.trim().toUpperCase()))
                    .map((doc) => ({ student: doc.id, name: doc.get("name") || doc.id }));
            }
        }

        tx.set(ref, {
            name,
            lecturer_id: lecturerId,
            lecturer_second_half_id: secondLecturerId,
            semesterId,
            school,
            lecturer: lecturer?.name || "Unassigned",
            lecturer_second_half: secondLecturer?.name || lecturer?.name || "Unassigned",
            students: initialStudents,
        }, { merge: true });
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

// Only unused courses (no roster, classes or announcements) may be deleted.
adminRoutes.post("/api/admin/delete-course", async (req, res) => {
    const body = req.body ?? {};
    const code = courseCode(body.code);
    const ref = col("courses").doc(code);
    await db.runTransaction(async (tx) => {
        const lock = await lockSchedule(tx);
        const course = (await tx.get(ref)).data();
        requireValue(course, "Course not found.", 404);
        const [sessions, announcements] = await Promise.all([
            tx.get(col("sessions").where("course", "==", code).limit(1)),
            tx.get(col("announcements").where("course", "==", code).limit(1)),
        ]);
        requireValue(!course.students?.length && sessions.empty && announcements.empty,
            "Only an unused course without enrollments, classes, or announcements can be deleted.", 409);
        tx.delete(ref);
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

// Replaces the set of courses a lecturer teaches (as First Half lecturer) in one go.
adminRoutes.post("/api/admin/lecturer-courses", async (req, res) => {
    const body = req.body ?? {};
    const lecturerId = validId(body.lecturerId);
    const { codes } = body;
    requireValue(Array.isArray(codes) && codes.length <= 100, "Select up to 100 courses.");
    const selected = new Set(codes.map(courseCode));

    await db.runTransaction(async (tx) => {
        const lock = await lockSchedule(tx);
        const lecturer = (await tx.get(col("users").doc(lecturerId))).data();
        requireValue(lecturer?.role === "lecturer" && isActive(lecturer), "Select an active lecturer.");

        const assigned = await tx.get(col("courses").where("lecturer_id", "==", lecturerId));
        const targets = [...selected];
        const requested = targets.length
            ? await tx.getAll(...targets.map((code) => col("courses").doc(code)))
            : [];
        requireValue(requested.every((doc) => doc.exists), "One or more courses no longer exist.", 404);

        const additions = requested.filter((doc) => doc.get("lecturer_id") !== lecturerId);
        const removals = assigned.docs.filter((doc) => !selected.has(doc.id));
        const changes = [...additions, ...removals];
        requireValue(changes.length <= 100, "Change up to 100 course assignments at a time.");

        const sessions = await Promise.all(
            changes.map((doc) => tx.get(col("sessions").where("course", "==", doc.id))),
        );
        const now = seconds();
        requireValue(!sessions.some((rows) => rows.docs.some((doc) => upcoming(doc.data(), now))),
            "Cancel or finish upcoming classes before changing their lecturer.", 409);

        for (const course of additions) {
            // Keep a distinct second-half lecturer; otherwise the new lecturer covers both halves.
            const previousFirst = course.get("lecturer_id") || "";
            const previousSecond = course.get("lecturer_second_half_id") || previousFirst;
            const secondId = previousSecond === previousFirst ? lecturerId : previousSecond;
            tx.update(course.ref, {
                lecturer_id: lecturerId,
                lecturer_second_half_id: secondId,
                lecturer: lecturer.name || lecturerId,
                lecturer_second_half: secondId === lecturerId
                    ? lecturer.name || lecturerId : course.get("lecturer_second_half") || "Unassigned",
            });
        }
        for (const course of removals) {
            // The second-half lecturer (if different) is promoted to cover the whole course.
            const secondId = course.get("lecturer_second_half_id") || "";
            const promoteSecond = secondId && secondId !== lecturerId;
            const promotedName = course.get("lecturer_second_half") || secondId;
            tx.update(course.ref, {
                lecturer_id: promoteSecond ? secondId : "",
                lecturer_second_half_id: promoteSecond ? secondId : "",
                lecturer: promoteSecond ? promotedName : "Unassigned",
                lecturer_second_half: promoteSecond ? promotedName : "Unassigned",
            });
        }
        if (changes.length) tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

// ---------- Classes ----------

// Schedules one class or a weekly/monthly series; all sessions are created atomically.
adminRoutes.post("/api/admin/class", async (req, res) => {
    const body = req.body ?? {};
    const { date, start, end, room } = proposedClass(body);
    const { until, frequency } = body;
    const code = courseCode(body.course);
    requireValue(!frequency || ["once", "weekly", "monthly"].includes(frequency), "Invalid repeat frequency.");
    requireValue(!["weekly", "monthly"].includes(frequency) || until, "Choose a repeat end date.");
    const dates = requestDates(date, frequency === "once" ? undefined : until, frequency);

    const count = await db.runTransaction(async (tx) => {
        const lock = await lockSchedule(tx);
        const course = (await tx.get(col("courses").doc(code))).data();
        requireValue(course?.lecturer_id, "Assign a lecturer before scheduling this course.");
        const semester = course.semesterId ? await tx.get(col("semesters").doc(course.semesterId)) : null;
        checkSemester(semester?.data(), dates);

        const assignedIds = [...new Set([course.lecturer_id, course.lecturer_second_half_id || course.lecturer_id])];
        const assignedDocs = await tx.getAll(...assignedIds.map((uid) => col("users").doc(uid)));
        const assignedProfiles = new Map(assignedDocs.map((doc) => [doc.id, doc.data()]));

        // Existing sessions in the date range, used for clash detection.
        const scheduled = await tx.get(
            col("sessions").where("date", ">=", dates[0]).where("date", "<=", dates.at(-1)),
        );
        const existing = scheduled.docs.map(withId);
        const now = seconds();
        const seriesId = dates.length > 1 ? id() : null;

        const classes = dates.map((day) => {
            requireValue(stamp(day, start) > now, "Choose a future class start time.");
            // The lecturer depends on which half of the semester the date falls in.
            const lecturerId = lecturerForDate(course, day, semester?.data());
            const lecturer = assignedProfiles.get(lecturerId);
            requireValue(lecturer?.role === "lecturer" && isActive(lecturer), "The assigned lecturer is inactive.");
            const session = validateSession({
                course: code, date: day, start, end, room, opens: start, closes: end,
                enabled: false, qr: false, gps: false, pw: false,
            }, null, { ...course, lecturer_id: lecturerId, code }, existing, now);
            return seriesId ? { ...session, seriesId } : session;
        });

        for (const session of classes) tx.create(col("sessions").doc(session.id), session);
        tx.set(lock, { nonce: id() });
        return classes.length;
    });
    res.json({ ok: true, count });
});

adminRoutes.post("/api/admin/edit-class", async (req, res) => {
    const body = req.body ?? {};
    const key = validId(body.id);
    const proposal = proposedClass(body);
    await db.runTransaction(async (tx) => {
        const session = (await tx.get(col("sessions").doc(key))).data();
        requireValue(session, "Class not found.", 404);
        const course = (await tx.get(col("courses").doc(session.course))).data();
        const semester = course?.semesterId ? await tx.get(col("semesters").doc(course.semesterId)) : null;
        // Reject if the lecturer assignment changed since the class was created.
        requireValue(course && lecturerForDate(course, session.date, semester?.data()) === session.lecturer_id,
            "The course lecturer assignment changed.", 409);
        await moveClass(tx, { ...session, id: key }, proposal, course, seconds());
    });
    res.json({ ok: true });
});

// Cancelling an already-cancelled class is a no-op.
adminRoutes.post("/api/admin/cancel-class", async (req, res) => {
    const body = req.body ?? {};
    const ref = col("sessions").doc(validId(body.id));
    await db.runTransaction(async (tx) => {
        const lock = await lockSchedule(tx);
        const session = (await tx.get(ref)).data();
        requireValue(session, "Class not found.", 404);
        if (session.cancelledAt) return;
        const now = seconds();
        requireValue(classCanMove(session, now), "The class or its attendance has already started.", 409);
        tx.update(ref, { cancelledAt: now, enabled: false, attendance_due: FieldValue.delete() });
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

adminRoutes.post("/api/admin/review-schedule-request", reviewScheduleRequest);

// ---------- Enrollment ----------

// Adds (or removes, when `remove` is true) students on a course roster and mirrors the change
// into the attendance records of the course's classes that have not opened yet.
adminRoutes.post("/api/admin/enrollment", async (req, res) => {
    const body = req.body ?? {};
    const code = courseCode(body.course);
    const { students, remove = false } = body;
    requireValue(
        Array.isArray(students) && students.length > 0 && students.length <= 100 && typeof remove === "boolean",
        "Provide 1–100 student accounts.",
    );
    const ids = [...new Set(students.map(validId))];

    await db.runTransaction(async (tx) => {
        const lock = await lockSchedule(tx);
        const ref = col("courses").doc(code);
        const course = (await tx.get(ref)).data();
        requireValue(course, "Course not found.", 404);

        const users = await tx.getAll(...ids.map((uid) => col("users").doc(uid)));
        requireValue(remove || users.every((doc) => doc.get("role") === "student" && isActive(doc.data())),
            "All added accounts must be active students.");

        const courseSessions = await tx.get(col("sessions").where("course", "==", code));
        const now = seconds();
        const roster = new Map((course.students ?? []).map((student) => [student.student, student]));
        const added = users.filter((doc) => !roster.has(doc.id)).map((doc) => ({
            student: doc.id, name: doc.get("name") || doc.id,
        }));

        // Only classes that are not cancelled and whose check-in has not opened can be updated.
        const editable = courseSessions.docs.filter((doc) => {
            const session = doc.data();
            return !session.cancelledAt && !session.attendance_opened &&
                now < Math.min(stamp(session.date, session.start), stamp(session.date, session.opens));
        });

        // New students must not end up with two overlapping classes from other courses.
        if (!remove && added.length && editable.length) {
            const dates = editable.map((doc) => doc.get("date")).sort();
            const other = await tx.get(
                col("sessions").where("date", ">=", dates[0]).where("date", "<=", dates.at(-1)),
            );
            const addedIds = new Set(added.map(({ student }) => student));
            const conflicts = other.docs.map((doc) => doc.data()).filter((session) =>
                session.course !== code && !session.cancelledAt &&
                session.records.some((record) => addedIds.has(record.student)));
            requireValue(!editable.some((doc) => conflicts.some((session) => {
                const target = doc.data();
                return session.date === target.date && target.start < session.end && target.end > session.start;
            })), "Enrollment would create an overlapping class for a student.", 409);
        }
        requireValue(editable.length <= 450, "Too many upcoming sessions to update at once.");

        if (remove) ids.forEach((uid) => roster.delete(uid));
        else added.forEach((student) => roster.set(student.student, student));
        tx.update(ref, { students: [...roster.values()] });

        for (const doc of editable) {
            const records = doc.get("records");
            const enrolled = new Set(records.map((record) => record.student));
            const updated = remove
                ? records.filter((record) => !ids.includes(record.student))
                : [...records, ...added.filter((student) => !enrolled.has(student.student)).map((student) => ({
                    ...student, status: "Not marked", reason: "", review_note: "", updated: null,
                }))];
            tx.update(doc.ref, { records: updated });
        }
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

// Applies semester enrollment upserts and deletions atomically, keeping uniattendEnrollments,
// course rosters, and upcoming session attendance records in sync.
async function applyEnrollmentChanges(tx, {
    upserts = [],
    deletedMatrics = [],
    semester = "",
    mode = "merge",
    autoCreateCourses = false,
    rejectSuspendedAdd = false,
}) {
    const lock = await lockSchedule(tx);
    const [semestersSnap, studentsSnap, enrollmentsSnap, coursesSnap, sessionsSnap] = await Promise.all([
        tx.get(col("semesters")),
        tx.get(col("users").where("role", "==", "student")),
        tx.get(enrollmentCol()),
        tx.get(col("courses")),
        tx.get(col("sessions").where("date", ">=", malaysiaToday())),
    ]);

    const now = seconds();
    const semesterName = semester.trim();
    const matchedSemester = semestersSnap.docs.find(
        (doc) => doc.get("name")?.trim().toLowerCase() === semesterName.toLowerCase(),
    );
    const semesterId = matchedSemester?.id ?? "";

    // Index student accounts by normalized matric number.
    const studentsByMatric = new Map();
    for (const doc of studentsSnap.docs) {
        const data = doc.data();
        const matric = data.idNumber?.trim().toUpperCase();
        if (!matric) continue;
        studentsByMatric.set(matric, [...(studentsByMatric.get(matric) ?? []), { id: doc.id, ...data }]);
    }

    // Track mutable course rosters in memory before writing.
    const courseState = new Map();
    for (const doc of coursesSnap.docs) {
        const data = doc.data();
        courseState.set(doc.id, {
            code: doc.id,
            data,
            roster: new Map((data.students ?? []).map((member) => [member.student, member])),
            isNew: false,
            dirty: false,
        });
    }

    const existingEnrollments = new Map(
        enrollmentsSnap.docs.map((doc) => [(doc.get("matric") || doc.id).trim().toUpperCase(), doc]),
    );

    // Deduplicate upserts by matric while preserving their normalized course lists.
    const upsertMap = new Map();
    for (const entry of upserts) {
        upsertMap.set(entry.matric, entry.courses);
    }

    // In replace mode, remove any existing enrollment in this semester not present in the CSV.
    const toDelete = new Set(deletedMatrics);
    if (mode === "replace") {
        const targetLower = semesterName.toLowerCase();
        for (const [matric, doc] of existingEnrollments) {
            if (upsertMap.has(matric)) continue;
            const docSem = (doc.get("semester") || "").trim().toLowerCase();
            const docSemId = doc.get("semesterId") || "";
            if ((targetLower && docSem === targetLower) || (semesterId && docSemId === semesterId)) {
                toDelete.add(matric);
            }
        }
    }

    // Create placeholder course entries for unknown course codes when requested.
    const createdCourses = [];
    if (autoCreateCourses) {
        for (const codes of upsertMap.values()) {
            for (const code of codes) {
                if (courseState.has(code)) continue;
                courseState.set(code, {
                    code,
                    data: {
                        name: `${code} (Placeholder)`,
                        school: "",
                        lecturer_id: "",
                        lecturer_second_half_id: "",
                        lecturer: "Unassigned",
                        lecturer_second_half: "Unassigned",
                        semesterId,
                    },
                    roster: new Map(),
                    isNew: true,
                    dirty: true,
                });
                createdCourses.push(code);
            }
        }
    }

    // Per-course roster diffs used to mirror changes into upcoming sessions.
    const courseAdded = new Map();   // code -> Map<uid, { student, name }>
    const courseRemoved = new Map(); // code -> Set<uid>
    const recordAdd = (code, student) => {
        const map = courseAdded.get(code) ?? new Map();
        map.set(student.student, student);
        courseAdded.set(code, map);
    };
    const recordRemove = (code, uid) => {
        const set = courseRemoved.get(code) ?? new Set();
        set.add(uid);
        courseRemoved.set(code, set);
    };

    // Apply deletions for registered accounts.
    for (const matric of toDelete) {
        for (const account of studentsByMatric.get(matric) ?? []) {
            for (const course of courseState.values()) {
                if (!course.roster.has(account.id)) continue;
                course.roster.delete(account.id);
                course.dirty = true;
                recordRemove(course.code, account.id);
            }
        }
    }

    // Apply upserts for registered accounts (unregistered matrics stay awaiting sign-up).
    for (const [matric, desiredCodes] of upsertMap) {
        const accounts = studentsByMatric.get(matric) ?? [];
        const activeAccounts = accounts.filter(isActive);
        requireValue(activeAccounts.length <= 1, `Multiple active student accounts share matric ${matric}.`, 409);

        const desiredSet = new Set(desiredCodes);
        if (activeAccounts.length === 0) {
            if (accounts.length > 0 && rejectSuspendedAdd) {
                const suspended = accounts[0];
                const addsCourse = desiredCodes.some(
                    (code) => courseState.has(code) && !courseState.get(code).roster.has(suspended.id),
                );
                requireValue(!addsCourse, `The account for ${matric} is suspended.`, 400);
                // Allow removing courses from a suspended account.
                for (const course of courseState.values()) {
                    if (course.roster.has(suspended.id) && !desiredSet.has(course.code)) {
                        course.roster.delete(suspended.id);
                        course.dirty = true;
                        recordRemove(course.code, suspended.id);
                    }
                }
            }
            continue;
        }

        const student = activeAccounts[0];
        const member = { student: student.id, name: student.name || student.id };
        for (const code of desiredCodes) {
            const course = courseState.get(code);
            if (!course || course.roster.has(student.id)) continue;
            course.roster.set(student.id, member);
            course.dirty = true;
            recordAdd(code, member);
        }
        for (const course of courseState.values()) {
            if (course.roster.has(student.id) && !desiredSet.has(course.code)) {
                course.roster.delete(student.id);
                course.dirty = true;
                recordRemove(course.code, student.id);
            }
        }
    }

    // Mirror roster changes into editable upcoming sessions and verify no overlapping classes.
    const sessionUpdates = new Map(); // sessionId -> { ref, records }
    const activeSessions = [];
    for (const doc of sessionsSnap.docs) {
        const session = doc.data();
        if (session.cancelledAt) continue;

        let records = session.records ?? [];
        if (isSessionEditable(session, now)) {
            const removed = courseRemoved.get(session.course);
            const added = courseAdded.get(session.course);
            if (removed?.size || added?.size) {
                let next = removed?.size
                    ? records.filter((record) => !removed.has(record.student))
                    : [...records];
                if (added?.size) {
                    const existingIds = new Set(next.map((record) => record.student));
                    for (const student of added.values()) {
                        if (existingIds.has(student.student)) continue;
                        next.push({
                            ...student,
                            status: "Not marked",
                            reason: "",
                            review_note: "",
                            updated: null,
                        });
                    }
                }
                if (next.length !== records.length || next.some((r, i) => r !== records[i])) {
                    sessionUpdates.set(doc.id, { ref: doc.ref, records: next });
                    records = next;
                }
            }
        }
        activeSessions.push({ id: doc.id, course: session.course, date: session.date, start: session.start, end: session.end, records });
    }

    if (courseAdded.size) {
        const sessionsByDate = new Map();
        for (const session of activeSessions) {
            sessionsByDate.set(session.date, [...(sessionsByDate.get(session.date) ?? []), session]);
        }
        for (const [code, addedMap] of courseAdded) {
            const addedIds = new Set(addedMap.keys());
            for (const target of activeSessions) {
                if (target.course !== code || !sessionUpdates.has(target.id)) continue;
                const sameDay = sessionsByDate.get(target.date) ?? [];
                const conflict = sameDay.some((other) =>
                    other.id !== target.id &&
                    other.course !== code &&
                    target.start < other.end &&
                    target.end > other.start &&
                    other.records.some((record) => addedIds.has(record.student)),
                );
                requireValue(!conflict, "Enrollment would create an overlapping class for a student.", 409);
            }
        }
    }

    // Guard against Firestore's 500-write transaction limit.
    const dirtyCourses = [...courseState.values()].filter((course) => course.dirty);
    const deleteDocs = [...toDelete].filter((matric) => existingEnrollments.has(matric));
    const totalWrites = deleteDocs.length + upsertMap.size + dirtyCourses.length + sessionUpdates.size + 1;
    requireValue(totalWrites <= 450, "Too many records to update at once. Split the CSV into smaller files.", 400);

    for (const matric of deleteDocs) {
        tx.delete(enrollmentCol().doc(matric));
    }
    for (const [matric, courses] of upsertMap) {
        tx.set(enrollmentCol().doc(matric), {
            matric,
            courses,
            semester: semesterName,
            semesterId,
            updatedAt: now,
        });
    }
    for (const course of dirtyCourses) {
        const payload = { ...course.data, students: [...course.roster.values()] };
        if (course.isNew) tx.create(col("courses").doc(course.code), payload);
        else tx.update(col("courses").doc(course.code), { students: payload.students });
    }
    for (const { ref, records } of sessionUpdates.values()) {
        tx.update(ref, { records });
    }
    tx.set(lock, { nonce: id() });

    return { createdCourses };
}

// Bulk-imports student enrollment records from a parsed CSV (merge or replace mode).
adminRoutes.post("/api/admin/enrollments/import", async (req, res) => {
    const body = req.body ?? {};
    const { records, mode = "merge", autoCreateCourses = true } = body;
    const semester = text(body.semester ?? "Current Semester", 1, 120, "Semester");
    requireValue(["merge", "replace"].includes(mode), "Invalid import mode.");
    requireValue(typeof autoCreateCourses === "boolean", "Invalid auto-create setting.");
    requireValue(Array.isArray(records) && records.length > 0 && records.length <= 200,
        "Provide 1–200 student enrollment rows.");

    const normalized = records.map((row) => {
        const matric = matricKey(row?.matric);
        requireValue(Array.isArray(row?.courses) && row.courses.length > 0 && row.courses.length <= 50,
            `Provide 1–50 course codes for ${matric}.`);
        return { matric, courses: [...new Set(row.courses.map(courseCode))] };
    });

    const result = await db.runTransaction((tx) =>
        applyEnrollmentChanges(tx, { upserts: normalized, semester, mode, autoCreateCourses }),
    );
    const courseCount = new Set(normalized.flatMap((row) => row.courses)).size;
    res.json({ ok: true, studentCount: normalized.length, courseCount, createdCourses: result.createdCourses });
});

// Creates or updates a single student's enrollment record by matric number.
adminRoutes.post("/api/admin/enrollments/save", async (req, res) => {
    const body = req.body ?? {};
    const matric = matricKey(body.matric);
    const semester = text(body.semester ?? "Current Semester", 1, 120, "Semester");
    const { courses, autoCreateCourses = true } = body;
    requireValue(typeof autoCreateCourses === "boolean", "Invalid auto-create setting.");
    requireValue(Array.isArray(courses) && courses.length > 0 && courses.length <= 50,
        "Provide 1–50 course codes.");
    const normalizedCourses = [...new Set(courses.map(courseCode))];

    const result = await db.runTransaction((tx) =>
        applyEnrollmentChanges(tx, {
            upserts: [{ matric, courses: normalizedCourses }],
            semester,
            mode: "merge",
            autoCreateCourses,
            rejectSuspendedAdd: true,
        }),
    );
    res.json({ ok: true, matric, courses: normalizedCourses, createdCourses: result.createdCourses });
});

// Removes a student's enrollment record and unenrolls them from all courses.
adminRoutes.post("/api/admin/enrollments/delete", async (req, res) => {
    const body = req.body ?? {};
    const matric = matricKey(body.matric);
    await db.runTransaction((tx) =>
        applyEnrollmentChanges(tx, { deletedMatrics: [matric] }),
    );
    res.json({ ok: true, matric });
});

// ---------- Semesters ----------

// Creates a semester, or updates one when `id` is given (existing classes must still fit).
adminRoutes.post("/api/admin/semester", async (req, res) => {
    const body = req.body ?? {};
    const name = text(body.name, 1, 120, "Semester name");
    const startDate = dateKey(body.startDate, "semester start date");
    const endDate = dateKey(body.endDate, "semester end date");
    requireValue(startDate <= endDate, "The semester end date must be on or after its start date.");
    const ref = col("semesters").doc(body.id ? validId(body.id) : id());

    await db.runTransaction(async (tx) => {
        const lock = await lockSchedule(tx);
        const duplicates = await tx.get(col("semesters").where("name", "==", name));
        requireValue(!duplicates.docs.some((row) => row.id !== ref.id),
            "A semester with this name already exists.", 409);

        if (body.id) {
            requireValue((await tx.get(ref)).exists, "Semester not found.", 404);
            const courses = await tx.get(col("courses").where("semesterId", "==", ref.id));
            const sessions = await Promise.all(
                courses.docs.map((doc) => tx.get(col("sessions").where("course", "==", doc.id))),
            );
            checkSemester({ startDate, endDate }, sessions.flatMap((rows) =>
                rows.docs.filter((doc) => !doc.get("cancelledAt")).map((doc) => doc.get("date"))));
        }
        tx.set(ref, { name, startDate, endDate });
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

adminRoutes.post("/api/admin/delete-semester", async (req, res) => {
    const body = req.body ?? {};
    const key = validId(body.id);
    const ref = col("semesters").doc(key);
    await db.runTransaction(async (tx) => {
        const lock = await lockSchedule(tx);
        const [semester, linked] = await Promise.all([
            tx.get(ref),
            tx.get(col("courses").where("semesterId", "==", key).limit(1)),
        ]);
        requireValue(semester.exists, "Semester not found.", 404);
        requireValue(linked.empty, "Reassign the semester’s courses before deleting it.", 409);
        tx.delete(ref);
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});
