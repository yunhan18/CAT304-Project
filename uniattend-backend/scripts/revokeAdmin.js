import { auth } from "../src/User and System Management/firebase.js";

const uid = process.argv[2]?.trim();
if (!uid) {
    throw new Error("Provide the Firebase UID of the account to update.");
}

const user = await auth.getUser(uid);
const claims = { ...user.customClaims };
delete claims.admin;

await auth.setCustomUserClaims(uid, claims);
await auth.revokeRefreshTokens(uid);

console.log(`UniAttend admin access removed for ${user.email ?? uid}.`);