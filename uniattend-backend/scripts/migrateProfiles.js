import { isDeepStrictEqual } from "node:util";
import { auth, col, db, projectId } from "../src/User and System Management/firebase.js";

const args = process.argv.slice(2);
const apply = args[0] === "--apply";
if (args.length && (args.length !== 2 || !apply || args[1] !== projectId)) {
    throw new Error(`Use no arguments to preview, or --apply ${projectId} to write.`);
}

const legacy = db.collection("uniattendUsers");
const current = col("users");
const totals = { copied: 0, merged: 0, unchanged: 0, review: 0 };
const normalizeEmail = (email) => typeof email === "string" ? email.trim().toLowerCase() : "";

function reconcile(source, destination, account) {
    const legacyProfile = source.data();
    if (!legacyProfile) return { action: "review", reason: "source profile disappeared" };
    const profile = destination.data() || {};
    const authenticatedEmail = normalizeEmail(account.email);
    for (const candidate of [legacyProfile, profile]) {
        if (authenticatedEmail && normalizeEmail(candidate.email) &&
            normalizeEmail(candidate.email) !== authenticatedEmail) {
            return { action: "review", reason: "profile email differs from Firebase Auth" };
        }
    }

    const conflicts = Object.keys(legacyProfile).filter((field) => {
        if (field === "uid" || (field === "email" && authenticatedEmail)) return false;
        return Object.hasOwn(profile, field) && !isDeepStrictEqual(legacyProfile[field], profile[field]);
    });
    // An omitted status is treated as Active by the attendance backend.
    if (destination.exists && (legacyProfile.status ?? "Active") !== (profile.status ?? "Active") &&
        !conflicts.includes("status")) conflicts.push("status");
    if (destination.exists && legacyProfile.role !== profile.role && !conflicts.includes("role")) {
        conflicts.push("role");
    }
    if (conflicts.length) {
        return {
            action: "review",
            reason: conflicts.join(", "),
            roles: { legacy: legacyProfile.role, users: profile.role },
            statuses: { legacy: legacyProfile.status, users: profile.status },
        };
    }

    const merged = { ...legacyProfile, ...profile, uid: source.id };
    if (account.email) merged.email = account.email;
    if (!destination.exists) return { action: "copied", merged };
    return isDeepStrictEqual(profile, merged) ? { action: "unchanged" } : { action: "merged", merged };
}

console.log(`${apply ? "Applying" : "Previewing"} profile migration in ${projectId}.`);
const snapshot = await legacy.get();
for (const source of snapshot.docs) {
    const uid = source.id;
    const destination = current.doc(uid);
    let result;
    try {
        const account = await auth.getUser(uid);
        result = apply
            ? await db.runTransaction(async (transaction) => {
                const [freshSource, freshDestination] = await transaction.getAll(source.ref, destination);
                const decision = reconcile(freshSource, freshDestination, account);
                if (decision.merged) transaction.set(destination, decision.merged);
                return decision;
            })
            : reconcile(source, await destination.get(), account);
    } catch (error) {
        if (error.code !== "auth/user-not-found") throw error;
        result = { action: "review", reason: "no Firebase Auth account with this UID" };
    }
    totals[result.action]++;
    if (result.action === "review") console.log(uid, result);
}

console.log(totals);
if (!apply) console.log("Preview only. No Firestore documents were written.");
if (totals.review) process.exitCode = 2;
