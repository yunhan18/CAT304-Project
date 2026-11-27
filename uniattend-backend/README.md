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

`src/server.js` starts the local API. `src/functions.js` exports the deployed API. Both use `src/api.js` to assemble middleware and routes from the three feature folders under `src`. The root README maps the folders to their responsibilities. `scripts/check.js` verifies live credentials with a read-only check.
