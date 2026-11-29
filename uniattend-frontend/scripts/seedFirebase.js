import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

import {
    initialSemesters,
    coursesData,
    timetableData,
    initialSessions,
    initialNotifications,
    initialAccounts,
    initialEnrollments
} from "../src/data/portalData.js";

const projectId = process.env.GCLOUD_PROJECT ?? "cat304-project-9a232";

initializeApp({
    credential: applicationDefault(),
    projectId
});

const auth = getAuth();
const db = getFirestore();

async function findOrCreateAuthUser(account) {
    let user;

    try {
        user = await auth.getUserByEmail(account.email);
        user = await auth.updateUser(user.uid, {
            displayName: account.name,
            password: account.password,
            disabled: account.status !== "Active"
        });
    } catch (error) {
        if (error.code !== "auth/user-not-found") throw error;

        user = await auth.createUser({
            email: account.email,
            password: account.password,
            displayName: account.name,
            disabled: account.status !== "Active"
        });
    }

    return user;
}

async function writeDocuments(collectionName, documents, getId) {
    for (let offset = 0; offset < documents.length; offset += 450) {
        const batch = db.batch();

        documents.slice(offset, offset + 450).forEach(item => {
            batch.set(
                db.collection(collectionName).doc(String(getId(item))),
                item,
                { merge: true }
            );
        });

        await batch.commit();
    }
}

async function seed() {
    const userProfiles = [];

    for (const account of initialAccounts) {
        const authUser = await findOrCreateAuthUser(account);
        const { password, ...profile } = account;

        userProfiles.push({
            ...profile,
            id: authUser.uid,
            email: authUser.email,
            name: authUser.displayName
        });
    }

    await Promise.all([
        writeDocuments("users", userProfiles, item => item.id),
        writeDocuments("semesters", initialSemesters, item => item.id),
        writeDocuments("courses", coursesData, item => item.code),
        writeDocuments("enrollments", initialEnrollments, item => item.matric),
        writeDocuments("timetable", timetableData, item => item.id),
        writeDocuments("sessions", initialSessions, item => item.id),
        writeDocuments("notifications", initialNotifications, item => item.id)
    ]);

    console.log(
        `Seeded ${userProfiles.length} demo accounts, ` +
        `${initialSemesters.length} semesters, ` +
        `${coursesData.length} courses, ${initialEnrollments.length} enrollments, ` +
        `${timetableData.length} timetable slots, ` +
        `${initialSessions.length} sessions, and ${initialNotifications.length} notifications.`
    );
}

seed().catch(error => {
    console.error("Firebase seeding failed:", error);
    process.exitCode = 1;
});
