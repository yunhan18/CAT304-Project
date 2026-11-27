# UniAttend Firebase backend

Local development requires Node.js 20.11.0 or later, Firebase Authentication, and Cloud Firestore. The Firebase Functions deployment uses the runtime configured in `firebase.json`.

Run these commands from the repository root. Store private credentials outside the project and configure their path in `uniattend-backend/.env`.

```sh
npm ci
npm run check --workspace=uniattend-backend
npm run start --workspace=uniattend-backend
```

Cloud startup reads and writes the configured Cloud Firestore database.

`src/server.js` starts the local API. `src/functions.js` exports the deployed API. Both use `src/api.js` to assemble middleware and routes from the three feature folders under `src`. The root README maps the folders to their responsibilities. `scripts/check.js` verifies live credentials with a read-only check.
