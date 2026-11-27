import { initializeApp, applicationDefault, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
export const projectId =
  process.env.FIREBASE_PROJECT_ID || "cat304-project-9a232";
// Production uses ADC (a local credential file or the deployed service identity).
// Both emulator hosts must be explicitly set to use the emulator mode.
const emulator = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST &&
  process.env.FIREBASE_AUTH_EMULATOR_HOST,
);
if (
  Boolean(process.env.FIRESTORE_EMULATOR_HOST) !==
  Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST)
)
  throw new Error("Set BOTH emulator hosts, or neither.");
const app =
  getApps()[0] ||
  initializeApp({
    projectId,
    ...(emulator ? {} : { credential: applicationDefault() }),
  });
export const auth = getAuth(app);
export const db = getFirestore(app);
export const collections = {
  users: "uniattendUsers",
  courses: "uniattendCourses",
  sessions: "uniattendSessions",
  announcements: "uniattendAnnouncements",
  notificationDevices: "uniattendNotificationDevices",
  reads: "uniattendReads",
  attempts: "uniattendAttempts",
  audit: "uniattendAudit",
  locks: "uniattendLocks",
};
export const col = (name) => db.collection(collections[name]);
