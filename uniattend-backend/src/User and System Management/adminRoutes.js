import { Router } from "express";
import { FieldValue } from "firebase-admin/firestore";
import { auth, col, db } from "./firebase.js";
import {
    id, lecturerForDate, requireValue, seconds, stamp, text, validId, validateSession,
} from "../Location Verification and Attendance Session Management/attendanceRules.js";

import {
    checkSemester, classCanMove, moveClass, proposedClass, requestDates, reviewScheduleRequest,
} from "../Location Verification and Attendance Session Management/scheduleRequests.js";

export const adminRoutes = Router();

async function resolveAdminProfile(req) {
    const snap = await col("users").doc(req.uid).get();
    let profile = snap.exists ? snap.data() : null;

    if (!profile && req.identity.email) {
        const normalizedEmail = req.identity.email.trim().toLowerCase();
        const adminDocs = await col("users").where("role", "==", "admin").get();
        const matched = adminDocs.docs.find((doc) => {
            const data = doc.data();
            return (
                data.uid === req.uid ||
                (typeof data.email === "string" &&
                    data.email.trim().toLowerCase() === normalizedEmail)
            );
        });
        if (matched) {
            profile = matched.data();
        }
    }

    if (profile && !isActive(profile)) {
        return { allowed: false, inactive: true, profile };
    }

    const allowed =
        req.identity.admin === true ||
        (typeof profile?.role === "string" &&
            profile.role.trim().toLowerCase() === "admin");

    return { allowed, inactive: false, profile };
}

// The shared API middleware verifies Firebase ID tokens before these routes run.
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

adminRoutes.use("/api/admin", async (req, res, next) => {
    try {
        const { allowed, inactive } = await resolveAdminProfile(req);
        requireValue(!inactive, "Account is inactive", 403);
        requireValue(allowed, "Administrator access is required.", 403);
        next();
    } catch (e) {
        next(e);
    }
});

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

function isActive(profile) {
    return profile?.status === undefined || profile.status === "Active";
}

function courseCode(value) {
    return validId(text(value, 1, 32, "Course code").toUpperCase());
}

function scheduleLock() {
    return col("locks").doc("schedule");
}

function upcoming(session, now) {
    return !session.cancelledAt && stamp(session.date, session.end) > now;
}

adminRoutes.get("/api/admin/manage", async (req, res) => {
    const today = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const [users, courses, sessions, semesters, requests] = await Promise.all([
        col("users").get(),
        col("courses").get(),
        col("sessions").where("date", ">=", today).get(),
        col("semesters").get(),
        col("scheduleRequests").get(),
    ]);
    res.json({
        semesters: semesters.docs.map((doc) => ({ ...doc.data(), id: doc.id }))
            .sort((a, b) => b.startDate.localeCompare(a.startDate)),
        requests: requests.docs.map((doc) => ({ ...doc.data(), id: doc.id }))
            .sort((a, b) => b.createdAt - a.createdAt),
        accounts: users.docs.map((doc) => {
            const { name, email, role, idNumber, department, status = "Active" } = doc.data();
            return { id: doc.id, name, email, role, idNumber, department, status };
        }),
        courses: courses.docs.map((doc) => {
            const {
                name, lecturer, lecturer_id, lecturer_second_half, lecturer_second_half_id,
                school, semesterId, students,
            } = doc.data();
            return {
                code: doc.id, name, lecturer, lecturer_id, lecturer_second_half,
                lecturer_second_half_id, school, semesterId, students: students ?? [],
            };
        }),
        sessions: sessions.docs.map((doc) => {
            const { course, date, start, end, room, cancelledAt } = doc.data();
            return { id: doc.id, course, date, start, end, room, editable: Boolean(classCanMove(doc.data(), seconds())), cancelled: Boolean(cancelledAt) };
        }).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    });
});

adminRoutes.post("/api/admin/account-status", async (req, res) => {
    const uid = validId(req.body.uid);
    const { status } = req.body;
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

// Store both half-semester lecturer assignments; a missing second lecturer reuses the first.
adminRoutes.post("/api/admin/course", async (req, res) => {
    const code = courseCode(req.body.code);
    const name = text(req.body.name, 1, 150, "Course name");
    const school = text(req.body.school, 1, 100, "School");
    const { editing } = req.body;
    const semesterId = req.body.semesterId ? validId(req.body.semesterId) : "";
    requireValue(typeof editing === "boolean", "Select whether to create or edit the course.");
    const lecturerId = req.body.firstLecturerId ? validId(req.body.firstLecturerId) : "";
    const secondLecturerId = req.body.secondLecturerId
        ? validId(req.body.secondLecturerId) : lecturerId;
    requireValue(!secondLecturerId || lecturerId, "Assign a First Half lecturer before the Second Half lecturer.");
    const ref = col("courses").doc(code);
    await db.runTransaction(async (tx) => {
        const lock = scheduleLock();
        await tx.get(lock);
        const course = (await tx.get(ref)).data();
        requireValue(editing ? course : !course,
            editing ? "Course not found." : "A course with this code already exists.", editing ? 404 : 409);
        const ids = [...new Set([lecturerId, secondLecturerId].filter(Boolean))];
        const lecturerDocs = ids.length ? await tx.getAll(...ids.map((uid) => col("users").doc(uid))) : [];
        const lecturerProfiles = new Map(lecturerDocs.map((doc) => [doc.id, doc.data()]));
        const lecturer = lecturerId ? lecturerProfiles.get(lecturerId) : null;
        const secondLecturer = secondLecturerId ? lecturerProfiles.get(secondLecturerId) : null;
        requireValue(!lecturerId || (lecturer?.role === "lecturer" &&
            (isActive(lecturer) || course?.lecturer_id === lecturerId)), "Select an active First Half lecturer.");
        requireValue(!secondLecturerId || (secondLecturer?.role === "lecturer" &&
            (isActive(secondLecturer) || course?.lecturer_second_half_id === secondLecturerId ||
                (!course?.lecturer_second_half_id && course?.lecturer_id === secondLecturerId))),
        "Select an active Second Half lecturer.");
        requireValue(!lecturerId || lecturer.department === school ||
            (course?.school === school && course?.lecturer_id === lecturerId),
        "The First Half lecturer must belong to the selected school.");
        requireValue(!secondLecturerId || secondLecturer.department === school ||
            (course?.school === school &&
                (course?.lecturer_second_half_id === secondLecturerId ||
                    (!course?.lecturer_second_half_id && course?.lecturer_id === secondLecturerId))),
        "The Second Half lecturer must belong to the selected school.");
        const semester = semesterId ? await tx.get(col("semesters").doc(semesterId)) : null;
        requireValue(!semesterId || semester.exists, "Semester not found.", 404);
        requireValue(secondLecturerId === lecturerId || semesterId,
            "Assign a semester before assigning a separate Second Half lecturer.");
        if (course && ((course.lecturer_id || "") !== lecturerId ||
            (course.lecturer_second_half_id || course.lecturer_id || "") !== secondLecturerId ||
            (course.semesterId || "") !== semesterId)) {
            const sessions = await tx.get(col("sessions").where("course", "==", code));
            const now = seconds();
            if ((course.lecturer_id || "") !== lecturerId ||
                (course.lecturer_second_half_id || course.lecturer_id || "") !== secondLecturerId) {
                requireValue(!sessions.docs.some((doc) => upcoming(doc.data(), now)),
                    "Cancel or finish upcoming classes before changing the lecturer.", 409);
            }
            checkSemester(semester?.data(), sessions.docs.filter((doc) => !doc.get("cancelledAt")).map((doc) => doc.get("date")));
        }
        tx.set(ref, {
            name,
            lecturer_id: lecturerId,
            lecturer_second_half_id: secondLecturerId,
            semesterId,
            school,
            lecturer: lecturer?.name || "Unassigned",
            lecturer_second_half: secondLecturer?.name || lecturer?.name || "Unassigned",
            students: course?.students ?? [],
        }, { merge: true });
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

adminRoutes.post("/api/admin/class", async (req, res) => {
    const { date, start, end, room } = proposedClass(req.body);
    const { until, frequency } = req.body;
    const code = courseCode(req.body.course);
    requireValue(!frequency || ["once", "weekly", "monthly"].includes(frequency), "Invalid repeat frequency.");
    requireValue(!["weekly", "monthly"].includes(frequency) || until, "Choose a repeat end date.");
    const dates = requestDates(date, frequency === "once" ? undefined : until, frequency);
    const count = await db.runTransaction(async (tx) => {
        const lock = scheduleLock();
        await tx.get(lock);
        const course = (await tx.get(col("courses").doc(code))).data();
        requireValue(course?.lecturer_id, "Assign a lecturer before scheduling this course.");
        const semester = course.semesterId ? await tx.get(col("semesters").doc(course.semesterId)) : null;
        checkSemester(semester?.data(), dates);
        const assignedIds = [...new Set([course.lecturer_id, course.lecturer_second_half_id || course.lecturer_id])];
        const assignedDocs = await tx.getAll(...assignedIds.map((uid) => col("users").doc(uid)));
        const assignedProfiles = new Map(assignedDocs.map((doc) => [doc.id, doc.data()]));
        const scheduled = await tx.get(col("sessions").where("date", ">=", dates[0]).where("date", "<=", dates.at(-1)));
        const existing = scheduled.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
        const now = seconds();
        const seriesId = dates.length > 1 ? id() : null;
        const classes = dates.map((day) => {
            requireValue(stamp(day, start) > now, "Choose a future class start time.");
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

adminRoutes.post("/api/admin/cancel-class", async (req, res) => {
    const ref = col("sessions").doc(validId(req.body.id));
    await db.runTransaction(async (tx) => {
        const lock = scheduleLock();
        await tx.get(lock);
        const session = (await tx.get(ref)).data();
        requireValue(session, "Class not found.", 404);
        if (session.cancelledAt) return;
        const now = seconds();
        requireValue(classCanMove(session, now),
            "The class or its attendance has already started.", 409);
        tx.update(ref, { cancelledAt: now, enabled: false, attendance_due: FieldValue.delete() });
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

adminRoutes.post("/api/admin/enrollment", async (req, res) => {
    const code = courseCode(req.body.course);
    const { students, remove = false } = req.body;
    requireValue(Array.isArray(students) && students.length > 0 && students.length <= 100 &&
        typeof remove === "boolean", "Provide 1–100 student accounts.");
    const ids = [...new Set(students.map(validId))];
    await db.runTransaction(async (tx) => {
        const lock = scheduleLock();
        await tx.get(lock);
        const ref = col("courses").doc(code);
        const course = (await tx.get(ref)).data();
        requireValue(course, "Course not found.", 404);
        const users = await tx.getAll(...ids.map((uid) => col("users").doc(uid)));
        requireValue(remove || users.every((doc) => doc.get("role") === "student" && isActive(doc.data())),
            "All added accounts must be active students.");
        const upcomingClasses = await tx.get(col("sessions").where("course", "==", code));
        const now = seconds();
        const roster = new Map((course.students ?? []).map((student) => [student.student, student]));
        const added = users.filter((doc) => !roster.has(doc.id)).map((doc) => ({
            student: doc.id, name: doc.get("name") || doc.id,
        }));
        const editable = upcomingClasses.docs.filter((doc) => {
            const session = doc.data();
            return !session.cancelledAt && !session.attendance_opened &&
                now < Math.min(stamp(session.date, session.start), stamp(session.date, session.opens));
        });
        if (!remove && added.length && editable.length) {
            const dates = editable.map((doc) => doc.get("date")).sort();
            const other = await tx.get(col("sessions").where("date", ">=", dates[0]).where("date", "<=", dates.at(-1)));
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
            const updated = remove ? records.filter((record) => !ids.includes(record.student))
                : [...records, ...added.filter((student) => !enrolled.has(student.student)).map((student) => ({
                    ...student, status: "Not marked", reason: "", review_note: "", updated: null,
                }))];
            tx.update(doc.ref, { records: updated });
        }
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

function dateKey(value, label) {
    const key = text(value, 10, 10, label);
    const date = new Date(key + "T00:00:00Z");
    requireValue(Number.isFinite(+date) && date.toISOString().slice(0, 10) === key, `Invalid ${label}.`);
    return key;
}

adminRoutes.post("/api/admin/semester", async (req, res) => {
    const name = text(req.body.name, 1, 120, "Semester name");
    const startDate = dateKey(req.body.startDate, "semester start date");
    const endDate = dateKey(req.body.endDate, "semester end date");
    requireValue(startDate <= endDate, "The semester end must be after its start.");
    const ref = req.body.id ? col("semesters").doc(validId(req.body.id)) : col("semesters").doc(id());

    await db.runTransaction(async (tx) => {
        const lock = scheduleLock();
        await tx.get(lock);
        const duplicates = await tx.get(col("semesters").where("name", "==", name));
        requireValue(!duplicates.docs.some((row) => row.id !== ref.id), "A semester with this name already exists.", 409);
        if (req.body.id) {
            requireValue((await tx.get(ref)).exists, "Semester not found.", 404);
            const courses = await tx.get(col("courses").where("semesterId", "==", ref.id));
            const sessions = await Promise.all(courses.docs.map((doc) =>
                tx.get(col("sessions").where("course", "==", doc.id))));
            checkSemester({ startDate, endDate }, sessions.flatMap((rows) =>
                rows.docs.filter((doc) => !doc.get("cancelledAt")).map((doc) => doc.get("date"))));
        }
        tx.set(ref, { name, startDate, endDate });
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

adminRoutes.post("/api/admin/delete-semester", async (req, res) => {
    const key = validId(req.body.id);
    await db.runTransaction(async (tx) => {
        const lock = scheduleLock();
        await tx.get(lock);
        const linked = await tx.get(col("courses").where("semesterId", "==", key).limit(1));
        requireValue(linked.empty, "Reassign the semester’s courses before deleting it.", 409);
        tx.delete(col("semesters").doc(key));
        tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});

adminRoutes.post("/api/admin/delete-course", async (req, res) => {
    const code = courseCode(req.body.code);
    const ref = col("courses").doc(code);
    await db.runTransaction(async (tx) => {
        const lock = scheduleLock();
        await tx.get(lock);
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

adminRoutes.post("/api/admin/edit-class", async (req, res) => {
    const key = validId(req.body.id);
    const proposal = proposedClass(req.body);
    await db.runTransaction(async (tx) => {
        const session = (await tx.get(col("sessions").doc(key))).data();
        requireValue(session, "Class not found.", 404);
        const course = (await tx.get(col("courses").doc(session.course))).data();
        const semester = course?.semesterId ? await tx.get(col("semesters").doc(course.semesterId)) : null;
        requireValue(course && lecturerForDate(course, session.date, semester?.data()) === session.lecturer_id,
            "The course lecturer assignment changed.", 409);
        await moveClass(tx, { ...session, id: key }, proposal, course, seconds());
    });
    res.json({ ok: true });
});

adminRoutes.post("/api/admin/review-schedule-request", reviewScheduleRequest);

adminRoutes.post("/api/admin/lecturer-courses", async (req, res) => {
    const lecturerId = validId(req.body.lecturerId);
    const { codes } = req.body;
    requireValue(Array.isArray(codes) && codes.length <= 100, "Select up to 100 courses.");
    const selected = new Set(codes.map(courseCode));

    await db.runTransaction(async (tx) => {
        const lock = scheduleLock();
        await tx.get(lock);
        const lecturer = (await tx.get(col("users").doc(lecturerId))).data();
        requireValue(lecturer?.role === "lecturer" && isActive(lecturer), "Select an active lecturer.");
        const assigned = await tx.get(col("courses").where("lecturer_id", "==", lecturerId));
        const targets = [...selected];
        const requested = targets.length ? await tx.getAll(...targets.map((code) => col("courses").doc(code))) : [];
        requireValue(requested.every((doc) => doc.exists), "One or more courses no longer exist.", 404);
        const additions = requested.filter((doc) => doc.get("lecturer_id") !== lecturerId);
        const removals = assigned.docs.filter((doc) => !selected.has(doc.id));
        const changes = [...additions, ...removals];
        requireValue(changes.length <= 100, "Change up to 100 course assignments at a time.");
        const sessions = await Promise.all(changes.map((doc) => tx.get(col("sessions").where("course", "==", doc.id))));
        const now = seconds();
        requireValue(!sessions.some((rows) => rows.docs.some((doc) => upcoming(doc.data(), now))),
            "Cancel or finish upcoming classes before changing their lecturer.", 409);
        for (const course of additions) {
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
            const secondId = course.get("lecturer_second_half_id") || "";
            const promoteSecond = secondId && secondId !== lecturerId;
            tx.update(course.ref, {
                lecturer_id: promoteSecond ? secondId : "",
                lecturer_second_half_id: promoteSecond ? secondId : "",
                lecturer: promoteSecond ? course.get("lecturer_second_half") || secondId : "Unassigned",
                lecturer_second_half: promoteSecond ? course.get("lecturer_second_half") || secondId : "Unassigned",
            });
        }
        if (changes.length) tx.set(lock, { nonce: id() });
    });
    res.json({ ok: true });
});
