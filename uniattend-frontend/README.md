# UniAttend

## Firebase setup

1. In Firebase Console, enable **Email/Password** under Authentication and create a
   Firestore database.
2. Deploy the rules in `firestore.rules` using the Firebase CLI from this folder:
   `firebase deploy --only firestore:rules --project cat304-project-9a232`
3. Configure Google Application Default Credentials for a service account with
   Firebase Authentication user-management and Firestore write permissions. Keep
   its key outside the repository and set `GOOGLE_APPLICATION_CREDENTIALS` to
   that file's path.
4. Seed/reseed the initial demo accounts and portal data with
   `npm run seed:firebase`. This provisions Auth users and writes their
   password-free profiles, courses, recurring timetable slots, sessions, and
   notifications. Demo passwords come from `src/data/portalData.js`.
5. Run the app with `npm run dev`.

The web Firebase config in `src/firebase.js` is public client configuration.
Restrict its API key and authorized domains in Google Cloud/Firebase settings.
Never put an Admin SDK service-account key in this frontend or commit it.

Collections used by the app: `users`, `courses`, `timetable`, `sessions`, and
`notifications`. Courses and recurring timetable slots are read from Firestore;
the app generates dated sessions from the timetable and syncs changes back.
