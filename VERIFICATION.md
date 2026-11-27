# UniAttend verification

- `npm run dev` started Firebase Authentication, the Firestore emulator, the backend, and Vite. The frontend and its proxied API health route both responded on port 5174.
- `npm test --workspace=uniattend-backend` passed five tests covering attendance windows, QR expiry, GPS validation, optional checks, and student record privacy.
- `npm run test:emulator --workspace=uniattend-backend` exercised course and timetable data, password-only check-in, QR with GPS, opening and closing, manual review and resolution, reminders, read receipts, and CSV export. Attendance changes were read back from the Firestore emulator.
- `npm run build --workspace=uniattend-frontend` passed with a bundle-size advisory.
- The connection check for live project `cat304-project-9a232` stopped because Google Application Default Credentials were unavailable. The cloud setup steps are in README.md.
- Camera scanning, physical-device GPS, and the browser's Print / Save PDF dialog still need device checks.
