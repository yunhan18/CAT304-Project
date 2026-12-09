import { initializeApp, applicationDefault, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
export const projectId =
    process.env.FIREBASE_PROJECT_ID || "cat304-project-9a232";
if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error("Remove the Firebase emulator host settings before starting cloud mode.");
}
const app =
    getApps()[0] ||
    initializeApp({
        projectId,
        credential: applicationDefault(),
    });
export const auth = getAuth(app);
export const db = getFirestore(app);
export const collections = {
    users: "uniattendUsers",
    courses: "uniattendCourses",
    semesters: "uniattendSemesters",
    scheduleRequests: "uniattendScheduleRequests",
    sessions: "uniattendSessions",
    announcements: "uniattendAnnouncements",
    notificationDevices: "uniattendNotificationDevices",
    reads: "uniattendReads",
    attempts: "uniattendAttempts",
    audit: "uniattendAudit",
    locks: "uniattendLocks",
};
export const col = (name) => db.collection(collections[name]);
