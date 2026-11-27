import { createHash } from "node:crypto";
import { getMessaging } from "firebase-admin/messaging";
import { col } from "../User and System Management/firebase.js";
import { requireValue, role } from "../Location Verification and Attendance Session Management/attendanceRules.js";

const enabled = process.env.FCM_ENABLED === "true" && !process.env.FIRESTORE_EMULATOR_HOST;

export async function registerNotifications(req, res, next) {
  try {
    requireValue(enabled, "Browser notifications are unavailable on this server", 503);
    role(req.user, "student");
    const token = req.body?.token;
    requireValue(typeof token === "string" && token.length <= 4096 && /^[\w:-]+$/.test(token), "Invalid notification token");
    const id = createHash("sha256").update(token).digest("hex");
    await col("notificationDevices").doc(id).set({ uid: req.uid, token });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
}

export async function notifyStudents(studentIds) {
  if (!enabled) return;
  for (let offset = 0; offset < studentIds.length; offset += 30) {
    const devices = await col("notificationDevices")
      .where("uid", "in", studentIds.slice(offset, offset + 30)).get();
    for (let index = 0; index < devices.size; index += 500) {
      const batch = devices.docs.slice(index, index + 500);
      const result = await getMessaging().sendEachForMulticast({
        tokens: batch.map((device) => device.get("token")),
        notification: {
          title: "UniAttend",
          body: "A class announcement or reminder is available.",
        },
      });
      const expired = result.responses.flatMap((response, position) =>
        response.error?.code === "messaging/registration-token-not-registered"
          ? [batch[position].ref.delete({ lastUpdateTime: batch[position].updateTime })]
          : [],
      );
      await Promise.allSettled(expired);
      if (result.failureCount) console.warn("UniAttend FCM delivery failures:", result.failureCount);
    }
  }
}
