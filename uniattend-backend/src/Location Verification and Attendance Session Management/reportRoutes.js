import { Router } from "express";
import { loadDashboardState } from "../System Dashboard and Lecturer Dashboard/dashboardRoutes.js";
import { role } from "./attendanceRules.js";
import { csvReport } from "./csvReport.js";

export const reportRoutes = Router();
reportRoutes.get("/api/export", async (req, res, next) => {
  try {
    role(req.user, "lecturer");
    const st = await loadDashboardState(req.user);
    res
      .type("text/csv")
      .attachment("attendance.csv")
      .send(
        csvReport(
          st.sessions.filter(
            (s) => !req.query.course || s.course === req.query.course,
          ),
        ),
      );
  } catch (e) {
    next(e);
  }
});
