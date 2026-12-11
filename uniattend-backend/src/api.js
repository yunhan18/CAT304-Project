import express from "express";
import { configureAccess, requireProfile } from "./User and System Management/access.js";
import { adminRoutes } from "./User and System Management/adminRoutes.js";
import { accountRoutes } from "./User and System Management/accountRoutes.js";
import { dashboardRoutes } from "./System Dashboard and Lecturer Dashboard/dashboardRoutes.js";
import { attendanceRoutes } from "./Location Verification and Attendance Session Management/attendanceRoutes.js";
import { scheduleRequestRoutes } from "./Location Verification and Attendance Session Management/scheduleRequests.js";
import { reportRoutes } from "./Location Verification and Attendance Session Management/reportRoutes.js";
import { ApiError } from "./Location Verification and Attendance Session Management/attendanceRules.js";
import { faceRoutes } from "./AI Facial Recognition Attendance/faceRoutes.js";

export const app = express();
configureAccess(app);
app.use(accountRoutes);
app.use(adminRoutes);
app.use("/api", requireProfile);
app.use(dashboardRoutes);
app.use(reportRoutes);
app.use(scheduleRequestRoutes);
app.use(attendanceRoutes);
app.use(faceRoutes);

app.use((req, res) => res.status(404).json({ error: "Endpoint not found" }));
app.use((err, req, res, next) => {
    if (err instanceof ApiError)
        return res.status(err.status).json({ error: err.message });
    if (err.type === "entity.parse.failed")
        return res.status(400).json({ error: "Invalid JSON" });
    if (err.type === "entity.too.large")
        return res.status(413).json({ error: "Request too large" });
    console.error("API error:", err.code || err.name, err.message);
    res
        .status(503)
        .json({
            error:
                "Firebase backend unavailable. Check server credentials, Firestore setup and the backend log.",
        });
});
