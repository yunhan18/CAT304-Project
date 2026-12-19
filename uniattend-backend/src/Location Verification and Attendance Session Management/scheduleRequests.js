import { Router } from "express";
import { col, db } from "../User and System Management/firebase.js";
import {
    authorize, id, lecturerForDate, requireValue, role, seconds, stamp, text, validId, validateSession, weeklyDates,
} from "./attendanceRules.js";

export const scheduleRequestRoutes = Router();

export function checkSemester(semester, dates) {
    if (semester) {
        requireValue(dates.every((date) => date >= semester.startDate && date <= semester.endDate),
            "Choose dates inside the course semester.");
    }
}

export function requestDates(date, until, frequency) {
    if (!until) return [date];
    if (frequency !== "monthly") {
        return weeklyDates(date, { until, weekdays: [new Date(date + "T00:00:00Z").getUTCDay()] });
    }
    const start = new Date(date + "T00:00:00Z");
    const end = new Date(until + "T00:00:00Z");
    requireValue(Number.isFinite(+start) && Number.isFinite(+end) &&
        start.toISOString().slice(0, 10) === date && end.toISOString().slice(0, 10) === until &&
        end >= start && end - start <= 182 * 86400000, "Choose valid repeat dates within 26 weeks.");
    const dates = [];
    for (let month = 0; month <= 6; month++) {
        const day = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + month, 1));
        const lastDay = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
        day.setUTCDate(Math.min(start.getUTCDate(), lastDay));
        if (day > end) break;
        dates.push(day.toISOString().slice(0, 10));
    }
    return dates;
}

export function classCanMove(session, now) {
    return session && !session.cancelledAt && !session.attendance_opened &&
        session.attendance_closed_at == null &&
        now < Math.min(stamp(session.date, session.start), stamp(session.date, session.opens));
}

export function proposedClass(body) {
    const date = text(body.date, 10, 10, "Date");
    const parsed = new Date(date + "T00:00:00Z");
    requireValue(Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date, "Choose a valid date.");
    const start = text(body.start, 5, 5, "Start time");
    const end = text(body.end, 5, 5, "End time");
    requireValue([start, end].every((value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)) && start < end,
        "Choose a valid start and end time.");
    return { date, start, end, room: text(body.room, 1, 150, "Venue") };
}

const scheduleFields = ["date", "start", "end", "room", "opens", "closes"];

function shiftedTime(time, original, replacement) {
    const minutes = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
    const shifted = minutes(time) + minutes(replacement) - minutes(original);
    requireValue(shifted >= 0 && shifted < 24 * 60, "The new attendance window crosses midnight.");
    return `${String(Math.floor(shifted / 60)).padStart(2, "0")}:${String(shifted % 60).padStart(2, "0")}`;
}

export async function moveClass(tx, session, proposal, course, now) {
    requireValue(classCanMove(session, now), "This class or its attendance has already started.", 409);
    const lock = col("locks").doc("schedule");
    await tx.get(lock);
    const [scheduled, semester] = await Promise.all([
        tx.get(col("sessions").where("date", "==", proposal.date)),
        course.semesterId ? tx.get(col("semesters").doc(course.semesterId)) : null,
    ]);
    checkSemester(semester?.data(), [proposal.date]);
    requireValue(lecturerForDate(course, proposal.date, semester?.data()) === session.lecturer_id,
        "The proposed date belongs to the other lecturer's half of the semester.", 409);
    const opens = shiftedTime(session.opens, session.start, proposal.start);
    const closes = shiftedTime(session.closes, session.end, proposal.end);
    requireValue(now < Math.min(stamp(proposal.date, proposal.start), stamp(proposal.date, opens)),
        "Choose a new class and attendance start time in the future.");
    const updated = validateSession({
        ...session, ...proposal, opens, closes,
    }, session, { ...course, lecturer_id: session.lecturer_id, code: session.course }, scheduled.docs.map((doc) => ({
        ...doc.data(), id: doc.id,
    })), now);
    const fields = Object.fromEntries([...scheduleFields, "attendance_due"].map((key) => [key, updated[key]]));
    tx.update(col("sessions").doc(session.id), fields);
    tx.set(lock, { nonce: id() });
}

scheduleRequestRoutes.get("/api/schedule-requests", async (req, res) => {
    role(req.user, "lecturer");
    const rows = await col("scheduleRequests").where("lecturerId", "==", req.uid).get();
    res.json(rows.docs.map((doc) => ({ ...doc.data(), id: doc.id }))
        .sort((a, b) => b.createdAt - a.createdAt));
});

scheduleRequestRoutes.post("/api/schedule-requests", async (req, res) => {
    role(req.user, "lecturer");
    const sessionId = validId(req.body.sessionId);
    const proposal = proposedClass(req.body);
    const reason = text(req.body.reason, 1, 500, "Reason");
    await db.runTransaction(async (tx) => {
        const profile = (await tx.get(req.profileRef)).data();
        requireValue(profile?.role === "lecturer" && (profile.status === undefined || profile.status === "Active"), "Lecturer access required.", 403);
        const session = (await tx.get(col("sessions").doc(sessionId))).data();
        const now = seconds();
        requireValue(classCanMove(session, now), "Choose an upcoming class whose attendance has not opened.");
        const course = (await tx.get(col("courses").doc(session.course))).data();
        authorize({ ...req.user, id: req.uid }, course);
        requireValue(session.lecturer_id === req.uid, "This classroom session is assigned to another lecturer.", 403);
        const lock = col("locks").doc(`schedule-request-${sessionId}`);
        const previousId = (await tx.get(lock)).data()?.requestId;
        const existing = previousId ? (await tx.get(col("scheduleRequests").doc(previousId))).data() : null;
        const ref = col("scheduleRequests").doc(id());
        requireValue(existing?.status !== "Pending", "This class already has a pending request.", 409);
        requireValue(scheduleFields.slice(0, 4).some((key) => session[key] !== proposal[key]), "Change the date, time, or venue first.");
        requireValue(stamp(proposal.date, proposal.start) > now, "Choose a proposed start time in the future.");
        const semester = course.semesterId ? await tx.get(col("semesters").doc(course.semesterId)) : null;
        checkSemester(semester?.data(), [proposal.date]);
        const original = Object.fromEntries(scheduleFields.map((key) => [key, session[key]]));
        tx.create(ref, {
            sessionId, course: session.course, lecturerId: req.uid, lecturer: req.user.name || "",
            original, proposal, reason, status: "Pending", createdAt: now,
        });
        tx.set(lock, { requestId: ref.id });
    });
    res.json({ ok: true });
});

scheduleRequestRoutes.post("/api/schedule-requests/withdraw", async (req, res) => {
    role(req.user, "lecturer");
    const ref = col("scheduleRequests").doc(validId(req.body.id));
    await db.runTransaction(async (tx) => {
        const request = (await tx.get(ref)).data();
        requireValue(request?.lecturerId === req.uid, "Request not found.", 404);
        requireValue(request.status === "Pending", "Only pending requests can be withdrawn.", 409);
        tx.update(ref, { status: "Withdrawn", reviewedAt: seconds() });
    });
    res.json({ ok: true });
});

export async function reviewScheduleRequest(req, res) {
    const ref = col("scheduleRequests").doc(validId(req.body.id));
    const { decision } = req.body;
    requireValue(["Approved", "Declined"].includes(decision), "Select a valid decision.");
    const note = text(req.body.note ?? "", 0, 500, "Review note");
    await db.runTransaction(async (tx) => {
        const request = (await tx.get(ref)).data();
        requireValue(request?.status === "Pending", "This request is no longer pending.", 409);
        const now = seconds();
        if (decision === "Approved") {
            const sessionDoc = await tx.get(col("sessions").doc(request.sessionId));
            const session = sessionDoc.data();
            requireValue(session && scheduleFields.every((key) => session[key] === request.original[key]),
                "The class changed after the request was submitted.", 409);
            const course = (await tx.get(col("courses").doc(request.course))).data();
            const semester = course?.semesterId ? await tx.get(col("semesters").doc(course.semesterId)) : null;
            requireValue(course && lecturerForDate(course, session.date, semester?.data()) === request.lecturerId &&
                session.lecturer_id === request.lecturerId,
                "The lecturer assignment changed after the request was submitted.", 409);
            await moveClass(tx, { ...session, id: sessionDoc.id }, request.proposal, course, now);
        }
        tx.update(ref, { status: decision, note, reviewedAt: now, reviewedBy: req.uid });
    });
    res.json({ ok: true });
}
