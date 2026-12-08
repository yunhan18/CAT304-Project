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


## AI Facial Recognition Attendance Module

### Setup (Python 3.12)

From the project root:

```powershell
cd uniattend-ai
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Generate an AI service key:

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

Set `AI_SERVICE_KEY` in `uniattend-ai/.env` and
`uniattend-backend/.env` using the same generated key.

### Run AI Service

```powershell
python -m uvicorn main:app --host 127.0.0.1 --port 8002 --env-file .env
```

- Health Check: http://127.0.0.1:8002/health
- API Documentation: http://127.0.0.1:8002/docs

The InsightFace model will be downloaded automatically
on the first run.

### Testing

Create a `test_images` folder in `uniattend-ai` containing:

- `person1.jpg` - Reference face
- `person2.jpg` - Same person
- `person3.jpg` - Different person

Use photographs obtained with consent.

Open a separate terminal and activate the virtual environment.

```powershell
python test_recognition.py
python test_api.py
```

Enter the AI service key when prompted.

Note: Do not commit `.env`, `.venv` or `test_images`.

Current status: AI engine, FastAPI service, Express backend
communication, Firebase facial profile storage and
authenticated registration status API completed.
