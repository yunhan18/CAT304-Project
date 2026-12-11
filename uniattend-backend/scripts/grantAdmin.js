import { auth, projectId } from "../src/User and System Management/firebase.js";

const uid = process.argv[2]?.trim();
if (!uid) {
    console.error("Usage: node scripts/grantAdmin.js <Firebase Authentication UID>");
    process.exitCode = 1;
} else {
    try {
        const user = await auth.getUser(uid);
        await auth.setCustomUserClaims(uid, { ...user.customClaims, admin: true });
        console.log(`Admin access granted to UID ${uid} in project ${projectId}.`);
    } catch (error) {
        console.error("Could not grant admin access:", error.message);
        process.exitCode = 1;
    }
}
