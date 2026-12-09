import { auth, col, db, projectId } from "../src/User and System Management/firebase.js";

const args = process.argv.slice(2);
const apply = args[0] === "--apply";

if (args.length && (args.length !== 2 || !apply || args[1] !== projectId)) {
    throw new Error(`Use no arguments to preview, or --apply ${projectId} to write.`);
}

const current = col("users");
const legacy = db.collection("users");
if (current.path === legacy.path) throw new Error("Source and destination must differ.");

console.log(`${apply ? "Applying" : "Previewing"} profile migration in ${projectId}.`);
const [oldProfiles, currentProfiles] = await Promise.all([legacy.get(), current.get()]);
const identifiers = new Set([...oldProfiles.docs, ...currentProfiles.docs].map((doc) => doc.id));
const totals = { copied: 0, uidUpdated: 0, unchanged: 0, conflicts: 0, skipped: 0 };

async function migrate(uid, transaction) {
    const destination = current.doc(uid);
    const source = legacy.doc(uid);
    const [existing, old] = transaction
        ? await transaction.getAll(destination, source)
        : await Promise.all([destination.get(), source.get()]);

    const legacyProfile = old.data();
    if (existing.exists) {
        const profile = existing.data();
        const conflicts = ["role", "status", "idNumber"].filter(
            (field) => legacyProfile?.[field] !== undefined &&
                profile[field] !== undefined && legacyProfile[field] !== profile[field],
        );
        const needsUid = profile.uid !== uid;
        if (needsUid) transaction?.update(destination, { uid });
        return { action: needsUid ? "uidUpdated" : "unchanged", conflicts };
    }

    if (!legacyProfile) return { action: "skipped", reason: "profile no longer exists" };
    let account;
    try {
        account = await auth.getUser(uid);
    } catch (error) {
        if (error.code === "auth/user-not-found") {
            return { action: "skipped", reason: "no Firebase Auth account with this UID" };
        }
        throw error;
    }
    if (legacyProfile.email && account.email &&
        legacyProfile.email.trim().toLowerCase() !== account.email.trim().toLowerCase()) {
        return { action: "skipped", reason: "profile and Firebase Auth email differ" };
    }

    const fields = ["name", "department", "idNumber", "role", "email", "createdAt"];
    const profile = Object.fromEntries(fields
        .filter((field) => legacyProfile[field] !== undefined)
        .map((field) => [field, legacyProfile[field]]));
    transaction?.create(destination, {
        ...profile,
        uid,
        status: legacyProfile.status || "Inactive",
        ...(account.email ? { email: account.email } : {}),
    });
    return { action: "copied" };
}

for (const uid of identifiers) {
    const result = apply
        ? await db.runTransaction((transaction) => migrate(uid, transaction))
        : await migrate(uid);
    totals[result.action]++;
    if (result.conflicts?.length) {
        totals.conflicts++;
        console.log(`Review ${uid}: ${result.conflicts.join(", ")} differ. Kept uniattendUsers values.`);
    }
    if (result.reason) console.log(`Skipped ${uid}: ${result.reason}.`);
}

console.log(totals);
if (!apply) console.log("Preview only. No Firestore documents were written.");
