# Firebase API

Base path `/api`. All routes except `/health` require `Authorization: Bearer <Firebase ID token>`. POST additionally requires JSON and `X-UniAttend: 1`. Browser origins must be allowlisted. Account roles are read from `uniattendUsers/{uid}`. Client-supplied role or user identifiers cannot impersonate another user.

Login, logout and account password changes are performed by Firebase Auth in the browser, not by separate backend credential endpoints.

| Method / endpoint | Authorized caller | Request / response |
| --- | --- | --- |
| GET /health | Public | Basic API liveness only; does not prove Firebase connectivity |
| GET /state | Signed-in profile | Own courses/sessions/records, announcements and user data |
| GET /export?course=CPC353 | Signed-in profile | CSV of authorized records; optional course filter |
| POST /session | Assigned lecturer | Course, date, start/end/opens/closes, room, enabled/qr/gps/pw, and optional id, lat/lon/radius or regeneratePassword. Newly generated six-character passwords appear only in the save response. |
| POST /toggle | Assigned lecturer | id and enabled (boolean). Changes to enabled rotate the QR secret. Existing callers that omit enabled toggle the current state. |
| POST /qr | Assigned lecturer | id; returns expiring token while attendance is open |
| POST /checkin | Enrolled student on roster | id plus required token, password and location |
| POST /review | Enrolled student on roster | id, reason |
| POST /record | Assigned lecturer | id, student, status Present/Absent/Excused, mandatory note |
| POST /announcement | Assigned lecturer | Optional id, course, title, body, category Announcement/Reminder |
| POST /read | Authorized course member | id; records per-user receipt for this announcement version |
| POST /notification-device | Enrolled student profile | Registers a browser FCM token for the signed-in student when live Cloud Messaging is enabled. |

GPS input: `{latitude, longitude, accuracy, timestamp}`; timestamp is Unix milliseconds. Session dates/times are interpreted at UTC+8. POST errors use 400/401/403/404/409/429 as appropriate. Backend Firebase failures return 503 without leaking private credentials.

Firestore collections:
- `uniattendUsers/{uid}`: name/email/role/matric; no account passwords (Firebase Auth owns those).
- `uniattendCourses/{code}`: lecturer assignment and enrolled students.
- `uniattendSessions/{id}`: times/settings and roster attendance array; secret fields `password_hash` and `qr_secret` never leave the backend.
- `uniattendAnnouncements/{id}` and `uniattendReads/{hash}`: announcements and versioned user read receipts.
- `uniattendAttempts/{hash}`: persistent per-user/session attempt window.
- `uniattendAudit/{id}`: actor/action/target/time for mutations.
- `uniattendLocks/schedule`: serializes class conflict checks across concurrent requests.

Admin SDK accesses Firestore using server IAM credentials. Client rules deny direct access. API authorization is therefore essential and is repeated inside mutation transactions. Audit entries are action logs, not a full before/after history. No student GPS coordinates are persisted.
