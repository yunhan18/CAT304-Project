import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { app } from "./api.js";
import { finalizeExpiredAttendance } from "./Location Verification and Attendance Session Management/finalizeAttendance.js";
// Optional deployed API. Hosting routes /api/** to this function.
export const uniattendApi = onRequest(
  { region: "asia-southeast1", maxInstances: 5, timeoutSeconds: 60 },
  app,
);
export const finalizeUniAttendAttendance = onSchedule(
  { region: "asia-southeast1", schedule: "* * * * *" },
  () => finalizeExpiredAttendance(),
);
