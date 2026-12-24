import { useEffect, useRef, useState } from "react";
import { MapPin, ScanLine } from "lucide-react";
import { Badge, Field } from "../User and System Management/FormElements";
import {
    api,
    prepareFaceAttendance,
    FACE_ATTENDANCE_CONSENT_VERSION
} from "../User and System Management/api";
import { gps } from "./location";
import FaceCamera from "../AI Facial Recognition Attendance/FaceCamera.jsx";

function Scanner({ onScan, onError }) {
  const video = useRef(),
    canvas = useRef();
  useEffect(() => {
    let stopped = false,
      stream,
      timer;
    async function start() {
      try {
        const { default: jsQR } = await import("jsqr");
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
        timer = setInterval(() => {
          const v = video.current,
            c = canvas.current;
          if (!v || !c || v.readyState < 2) return;
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(v, 0, 0);
          const d = ctx.getImageData(0, 0, c.width, c.height);
          const code = jsQR(d.data, d.width, d.height);
          if (code) {
            onScan(code.data);
          }
        }, 250);
      } catch {
        onError(
          new Error(
            "Cannot access camera. Allow permission on HTTPS/localhost, or upload a QR image.",
          ),
        );
      }
    }
    start();
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <>
      <video ref={video} muted playsInline className="camera" />
      <canvas ref={canvas} hidden />
    </>
  );
}
async function decodeFile(file) {
  const { default: jsQR } = await import("jsqr");
  const bitmap = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = bitmap.width;
  c.height = bitmap.height;
  const ctx = c.getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const d = ctx.getImageData(0, 0, c.width, c.height);
  const qr = jsQR(d.data, d.width, d.height);
  if (!qr) throw new Error("No QR code found in that image.");
  return qr.data;
}
export function QRPanel({ session, run }) {
  const [src, setSrc] = useState(""),
    [expires, setExpires] = useState(0);
  const { id, qrMode = "30" } = session;
  useEffect(() => {
    let alive = true;
    let timer;
    const refresh = async () => {
      try {
        const [q, { default: QRCode }] = await Promise.all([
          api("qr", { id }),
          import("qrcode"),
        ]);
        const receivedAt = performance.now();
        const image = await QRCode.toDataURL(q.token, {
          width: 300,
          margin: 2,
        });
        if (alive) {
          setSrc(image);
          setExpires(q.expires);
          const delay = q.refreshAfterMs ?? 30_000;
          timer = setTimeout(refresh, Math.max(100, delay - (performance.now() - receivedAt)));
        }
      } catch (e) {
        if (alive) {
          setSrc("");
          setExpires(0);
          run(() => Promise.reject(e));
          timer = setTimeout(refresh, 5000);
        }
      }
    };
    refresh();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, qrMode]);
  return (
    <section className="qr-panel">
      <h3>Scan to verify attendance</h3>
      {src && <img src={src} alt="Session attendance QR code" />}
      <p>
        {qrMode === "fixed" ? "Fixed code." : `Refreshes every ${qrMode} seconds.`} Current code expires at{" "}
        {expires ? new Date(expires * 1000).toLocaleTimeString() : "…"}.
      </p>
      <small>Students still need every other enabled check.</small>
    </section>
  );
}
export function PasswordPanel({ session }) {
  const [result, setResult] = useState(null);
  const [request, setRequest] = useState({ attempt: 0, replaceLegacy: false });
  useEffect(() => {
    let alive = true;
    api("session-password", { id: session.id, replaceLegacy: request.replaceLegacy }).then(
      (value) => { if (alive) setResult(value); },
      (error) => {
        if (alive) setResult({
          error: error.status === 404 && error.message === "Endpoint not found"
            ? "The connected backend needs the latest UniAttend version. Restart the local server or update the hosted backend."
            : error.message,
        });
      },
    );
    return () => { alive = false; };
  }, [session.id, request]);

  function loadPassword(replaceLegacy = false) {
    setResult(null);
    setRequest((previous) => ({ attempt: previous.attempt + 1, replaceLegacy }));
  }

  return (
    <section className="qr-panel">
      <h3>Attendance password</h3>
      {!result && <p role="status">Loading password…</p>}
      {result?.error && (
        <>
          <p role="alert">{result.error}</p>
          <button type="button" className="secondary" onClick={() => loadPassword()}>Retry</button>
        </>
      )}
      {result?.password && <strong className="attendance-password">{result.password}</strong>}
      {result?.password === null && (
        <>
          <p>This session’s original password cannot be displayed. Generating a new one replaces it.</p>
          <button type="button" className="secondary" onClick={() => loadPassword(true)}>
            Generate new password
          </button>
        </>
      )}
    </section>
  );
}

export async function submitCheckIn(
    session,
    { password, token } = {}
) {

    if (session.face) {

        throw new Error(
            "Facial verification is required for this session."
        );
    }

    const location = session.gps
        ? await gps()
        : undefined;

    await api("checkin", {
        id: session.id,
        password,
        token,
        location
    });
}

export function CheckIn({ s, run, refresh, reviewOnly, busy, onCancel }) {
  const [password, setPassword] = useState(""),
    [token, setToken] = useState(""),
    [scan, setScan] = useState(false),
    [reason, setReason] = useState("");
  const [faceConsentGiven, setFaceConsentGiven] = useState(false);
  const [faceAttempt, setFaceAttempt] = useState(null);
  return (
    <div className="attendance-entry">
      {!reviewOnly && !faceAttempt && (
        <form
          onSubmit={(e) => {

            e.preventDefault();

            if (
              busy ||
              (s.qr && !token) ||
              (s.face && !faceConsentGiven)
            ) {

              return;
            }

            setScan(false);

            run(async () => {

              if (s.face) {

                // Check application facial registration status
                const status = await api("face/status");

                if (status.applicationRegistered !== true) {

                    throw new Error(
                        "Please register your face in Account Settings " +
                        "or request manual review."
                    );
                }

                // Obtain location only when required
                const location = s.gps
                    ? await gps()
                    : undefined;

                // Validate preliminary attendance requirements
                const attempt = await prepareFaceAttendance(
                    s.id,
                    {
                        password,
                        token,
                        location
                    }
                );

                // Open facial verification camera
                setFaceAttempt(attempt);

                return;
              }

              // Existing attendance workflow
              await submitCheckIn(s, {
                password,
                token
              });

              onCancel();

              await refresh();
            });
          }}
        >
          {!!s.qr && (
            <div className="stack">
              <button
                type="button"
                className="secondary"
                onClick={() => setScan(!scan)}
              >
                <ScanLine size={17} />
                {scan ? "Stop camera" : "Scan QR code"}
              </button>
              {scan && (
                <Scanner
                  onScan={(value) => {
                    setToken(value);
                    setScan(false);
                  }}
                  onError={(e) => {
                    setScan(false);
                    run(() => Promise.reject(e));
                  }}
                />
              )}
              <Field label="Or upload the current QR image">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files[0];
                    if (f) run(async () => setToken(await decodeFile(f)));
                  }}
                />
              </Field>
              {token && (
                <Badge>QR captured — submit before it expires</Badge>
              )}
            </div>
          )}
          {!!s.pw && (
            <Field label="Session password">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          )}
          {!!s.gps && (
            <p>
              <MapPin size={16} /> Your current location will be checked
              within {s.radius} m of the classroom. Allow location access
              when prompted.
            </p>
          )}
          {!!s.face && (

            <div className="face-consent">

              <h4>Facial Verification Consent</h4>

              <p>
                A short silent video will be recorded to verify
                your identity and complete the liveness challenges.
              </p>

              <p>
                The video will be processed temporarily by the
                facial recognition service and compared with your
                registered facial profile. Your attendance verification
                outcome will be recorded.
              </p>

              <label className="face-consent-checkbox">

                <input
                  type="checkbox"
                  checked={faceConsentGiven}
                  disabled={busy}
                  onChange={e =>
                    setFaceConsentGiven(e.target.checked)
                  }
                />

                <span>
                  I agree to facial video processing for this
                  attendance session.
                </span>

              </label>

              <p className="ua-muted">
                If you cannot complete facial verification or do not
                wish to provide consent, you may request manual review.
              </p>

            </div>
          )}

          <button
            disabled={
              busy ||
              (!!s.qr && !token) ||
              (!!s.face && !faceConsentGiven)
            }
          >

            {s.face
              ? "Continue to Facial Verification"
              : "Submit attendance"
            }

          </button>
        </form>
      )}
      {faceAttempt && !reviewOnly && (

        <div className="face-consent">

          <h4>Facial Attendance Verification</h4>

          <p>
            Complete the facial liveness challenges and submit
            your recording to verify attendance.
          </p>

          <p className="ua-muted">
            If the attendance attempt expires, return to the
            attendance checks and start again.
          </p>

          <FaceCamera

            key={s.id + ":" + faceAttempt.attemptId}

            mode="attendance"

            attendanceSessionId={s.id}

            attendanceAttemptId={faceAttempt.attemptId}

            attendanceConsentVersion={
                FACE_ATTENDANCE_CONSENT_VERSION
            }

            onClose={() => {

                setFaceAttempt(null);

                setFaceConsentGiven(false);

                setToken("");

                setPassword("");

            }}

            onAttendanceRecorded={() => {

                onCancel();

                run(async () => {

                    await refresh();

                });

            }}

          />

        </div>

      )}
      {!faceAttempt && (
        <details open={reviewOnly || undefined}>
        <summary>Request manual review</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("review", { id: s.id, reason });
              onCancel();
              await refresh();
            });
          }}
        >
          <Field label="Explain why your attendance needs review">
            <textarea
              required
              minLength={5}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <button className="secondary" disabled={busy}>Submit request</button>
        </form>
        </details>
      )}
      {!faceAttempt && (

        <button
          type="button"
          className="plain"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>

      )}
    </div>
  );
}
