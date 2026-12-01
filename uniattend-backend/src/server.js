import { app } from "./api.js";
import { finalizeExpiredAttendance } from "./Location Verification and Attendance Session Management/finalizeAttendance.js";
const port = Number(process.env.PORT || 8001);
app.listen(port, process.env.HOST || "127.0.0.1", () =>
  console.log(`UniAttend Firebase API: http://127.0.0.1:${port}`),
);
async function updateAbsences() {
  try {
    await finalizeExpiredAttendance();
  } catch (error) {
    console.error("Attendance finalization failed:", error.code || error.message);
  } finally {
    setTimeout(updateAbsences, 60000).unref();
  }
}
updateAbsences();
