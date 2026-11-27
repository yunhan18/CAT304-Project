# UniAttend

UniAttend uses Cloud Firestore in `cat304-project-9a232` for courses, profiles, class sessions, attendance, and announcements. The React dashboard reads and updates that data through the Express API. Firebase Authentication handles sign-in.

## Code folders

Open `src` inside either `uniattend-frontend` or `uniattend-backend`. Both use the same three feature folders.

| Feature folder | Frontend | Backend |
| --- | --- | --- |
| User and System Management | Sign-in, account settings, Firebase Auth, and API client | Firebase Admin setup and API access checks |
| System Dashboard and Lecturer Dashboard | Student and lecturer dashboards, timetable, announcements, and reports | Dashboard data and CSV export |
| Location Verification and Attendance Session Management | Session setup, GPS capture, QR scanning, password check-in, and manual review | Session transactions, attendance rules, and GPS, QR, and password validation |

The frontend `src` contains the three feature folders and `main.jsx`. Shared UI components, campus time helpers, and base styles live in User and System Management. Dashboard styles live with the dashboard. The backend starts through `src/server.js` locally or `src/functions.js` on Firebase.

## Cloud startup

Requires Node.js 20.11.0 or later.

1. In the Firebase console, open **`cat304-project-9a232` → Project settings → Service accounts → Firebase Admin SDK**. Click **Generate new private key** and save the downloaded JSON outside the project folder. If you already have a key for this project, use that file.
2. Open PowerShell in the `CAT304-Project` folder. Replace the example path with the actual path to your downloaded key. Then install the project dependencies.

   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:/Users/your-name/Downloads/your-firebase-admin-key.json"
   npm install
   ```

3. In the same PowerShell window, start UniAttend.

   ```powershell
   npm run dev
   ```
4. Wait for the Firebase connection check to pass, then Ctrl+click [http://localhost:5175/](http://localhost:5175/). Sign in with a Firebase Authentication account linked to a Firestore profile and course. Keep PowerShell running while you use the app. Press Ctrl+C to stop it.

To keep the key path across terminal sessions, set `GOOGLE_APPLICATION_CREDENTIALS` in the git-ignored `uniattend-backend/.env`. For a new database, follow [FIRESTORE_SETUP.md](FIRESTORE_SETUP.md).

## Attendance

In Class Management, schedule a class and set its attendance window in Malaysia time. Enable the session password or QR code and turn on GPS only if needed. Password mode generates a six-character code when you save. Share that code with students upon opening attendance. The class settings can generate a replacement. For a QR check-in, the lecturer opens the class and displays its code. The student selects the same class under Attendance, scans the code and submits the check-in. A student can request manual review from the class page, and the lecturer can resolve it from the roster. Reports supports CSV and the browser's Print / Save PDF dialog.

## Browser push notifications

For live Firebase, configure a Web Push key pair in the Firebase console under Cloud Messaging. Set the public key as `VITE_FIREBASE_VAPID_KEY` in `uniattend-frontend/.env` and set `FCM_ENABLED=true` for the backend. The backend service account needs permission to send FCM messages. Restart the backend and rebuild the frontend after changing these settings. Students can opt in from Announcements on HTTPS or localhost.

Announcements and reminders are saved in Firestore. FCM delivers a generic notification to opted-in students in the course.
