# Run UniAttend locally

## Code folders

Open `src` inside either `uniattend-frontend` or `uniattend-backend`. Both use the same three feature folders.

| Feature folder | Frontend | Backend |
| --- | --- | --- |
| User and System Management | Sign-in, account settings, Firebase Auth, and API client | Firebase Admin setup and API access checks |
| System Dashboard and Lecturer Dashboard | Student and lecturer dashboards, timetable, announcements, and reports | Dashboard data and CSV export |
| Location Verification and Attendance Session Management | Session setup, GPS capture, QR scanning, password check-in, and manual review | Session transactions, attendance rules, and GPS, QR, and password validation |

The frontend `src` contains the three feature folders and `main.jsx`. Shared UI components, campus time helpers, and base styles live in User and System Management. Dashboard styles live with the dashboard. The backend starts through `src/server.js` locally or `src/functions.js` on Firebase.

## Local startup

1. Install Node.js 22+ and Java 21+.
2. Open PowerShell in the project root (`CAT304-Project`). To override the local defaults, copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
3. Install the project packages:
   ```powershell
   npm install
   ```
4. Start the Firebase emulators, backend, and frontend:
   ```powershell
   npm run dev
   ```
5. Open http://localhost:5174.

The local stack uses the `demo-uniattend` Firebase emulators. The backend seeds demo data on startup, and you can inspect the Firestore documents at http://127.0.0.1:4000/firestore. The emulator data is temporary.

| Role | Demo email | Demo password |
| --- | --- | --- |
| Lecturer | lecturer1@uniattend.test | Lecturer123! |
| Student | st007@uniattend.test | Student123! |

In Class Management, schedule a class and set its attendance window in Malaysia time. Enable the session password or QR code and turn on GPS only if needed. Password mode generates a six-character code when you save. Share that code with students upon opening attendance. The class settings can generate a replacement. For a QR check-in, the lecturer opens the class and displays its code. The student selects the same class under Attendance, scans the code and submits the check-in. A student can request manual review from the class page, and the lecturer can resolve it from the roster. Reports supports CSV and the browser's Print / Save PDF dialog.

## Run against Cloud Firestore

1. In Firebase project `cat304-project-9a232`, create the default Firestore database and enable Email/Password for the existing account flow. The Auth accounts need matching Firestore user profiles and course memberships.
2. Copy `uniattend-backend/.env.example` to `uniattend-backend/.env`. In that file, point `GOOGLE_APPLICATION_CREDENTIALS` to an authorized service-account JSON outside the repository, or use existing Application Default Credentials. Leave both emulator hosts unset.
3. Run `npm run check --workspace=uniattend-backend` to verify the connection.
4. In separate terminals, run `npm run start --workspace=uniattend-backend` and `npm run dev --workspace=uniattend-frontend`. Leave `VITE_USE_FIREBASE_EMULATORS` unset or set it to `false` in the frontend environment. Open http://localhost:5174.

The React frontend reads Firestore data through the Node.js/Express API. The API checks course access before returning dashboard or attendance records.

## Browser push notifications

For live Firebase, configure a Web Push key pair in the Firebase console under Cloud Messaging. Set the public key as `VITE_FIREBASE_VAPID_KEY` in `uniattend-frontend/.env` and set `FCM_ENABLED=true` for the backend. The backend service account needs permission to send FCM messages. Restart the backend and rebuild the frontend after changing these settings. Students can opt in from Announcements on HTTPS or localhost.

Announcements and reminders are always saved in Firestore. The local emulator supports the in-app feed and read receipts. Live FCM delivers a generic notification to opted-in students in the course.
