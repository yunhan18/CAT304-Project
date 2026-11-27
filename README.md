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
4. Ctrl+click [http://localhost:5175/](http://localhost:5175/) when Vite prints the link. The frontend and API start together. Sign in with a Firebase Authentication account linked to a Firestore profile and course. Keep PowerShell running while you use the app. Press Ctrl+C to stop it.

To keep the key path across terminal sessions, set `GOOGLE_APPLICATION_CREDENTIALS` in the git-ignored `uniattend-backend/.env`. If the app cannot connect, run `npm run check --workspace=uniattend-backend`. For a new database, follow [FIRESTORE_SETUP.md](FIRESTORE_SETUP.md).


