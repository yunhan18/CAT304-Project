# UniAttend

## Run locally

With Node.js 20.11.0 or later, run these commands from the project root:

```powershell
npm install
npm run dev
```

Open [http://localhost:5175/](http://localhost:5175/). The frontend and backend start together.

If you're setting up the project on a new machine, copy `uniattend-backend/.env.example` to `uniattend-backend/.env` once and set `GOOGLE_APPLICATION_CREDENTIALS` to the path of your Firebase Admin SDK key file.
