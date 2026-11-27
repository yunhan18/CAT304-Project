# UniAttend Firebase backend

This replaces Python/SQLite. Node.js 22+, Firebase Authentication and Cloud Firestore are required.

Run these commands from the repository root. Store private credentials outside the project and configure their path in `uniattend-backend/.env`.

```sh
npm ci
npm run check --workspace=uniattend-backend
npm run seed --workspace=uniattend-backend
npm run start --workspace=uniattend-backend
```

`seed` explicitly creates demo users/data in the configured project; it preserves matching existing data and passwords. `start` never seeds data automatically.

```sh
npm test --workspace=uniattend-backend
```

`src/functions.js` exports the optional deployed API; `src/server.js` starts the local API. `src/domain.js` contains tested validation, QR, GPS and attendance rules. `src/api.js` applies authorization and Firestore transactions. `src/firebase.js` initializes the Admin SDK. `scripts/check.js` confirms live credentials without modifying data.
