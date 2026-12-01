# UniAttend

## Run locally

With Node.js 20.11.0 or later, run these commands from the project root:

```powershell
npm install
npm run dev
```

Open [http://localhost:5175/](http://localhost:5175/). The frontend and backend start together.

If you're setting up the project on a new machine, copy `uniattend-backend/.env.example` to `uniattend-backend/.env` once and set `GOOGLE_APPLICATION_CREDENTIALS` to the path of your Firebase Admin SDK key file.

Use **Login** if you already have a UniAttend profile. If the app says your account has no profile, choose **Sign Up** with the same email and password to finish setting up your account.
