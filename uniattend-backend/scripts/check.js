import { auth, col, projectId } from "../src/User and System Management/firebase.js";
try {
  await auth.listUsers(1);
  const users = await col("users").limit(1).get();
  console.log(`Connected to Firebase project: ${projectId}`);
  console.log(
    `Authentication Admin access: OK; Firestore access: OK; UniAttend profiles: ${users.empty ? "none yet — see README for setup" : "present"}`,
  );
} catch (e) {
  console.error("Firebase connection check failed:", e.code || "", e.message);
  process.exitCode = 1;
}
