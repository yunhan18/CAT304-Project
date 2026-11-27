import { useEffect, useRef, useState } from "react";
import { MapPin, ScanLine } from "lucide-react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { Badge, Field } from "../User and System Management/FormElements";
import { api } from "../User and System Management/api";
import { gps } from "./location";

function Scanner({ onScan, onError }) {
  const video = useRef(),
    canvas = useRef();
  useEffect(() => {
    let stopped = false,
      stream,
      timer;
    async function start() {
      try {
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
      } catch (e) {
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
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      try {
        const q = await api("qr", { id: session.id });
        const image = await QRCode.toDataURL(q.token, {
          width: 300,
          margin: 2,
        });
        if (alive) {
          setSrc(image);
          setExpires(q.expires);
        }
      } catch (e) {
        if (alive) run(() => Promise.reject(e));
      }
    };
    refresh();
    const t = setInterval(refresh, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [session.id]);
  return (
    <section className="qr-panel">
      <h3>Scan to verify attendance</h3>
      {src && <img src={src} alt="Session attendance QR code" />}
      <p>
        Refreshes every 30 seconds. Current code expires at{" "}
        {expires ? new Date(expires * 1000).toLocaleTimeString() : "…"}.
      </p>
      <small>Students still need every other enabled check.</small>
    </section>
  );
}
export function CheckIn({ s, run, refresh }) {
  const [password, setPassword] = useState(""),
    [token, setToken] = useState(""),
    [scan, setScan] = useState(false),
    [reason, setReason] = useState("");
  const r = s.records[0];
  const available = !["Present", "Pending Review", "Excused"].includes(
    r?.status,
  );
  return (
    <section className="panel">
      <div className="section-heading">
        <h3>Your attendance</h3>
        <Badge>{r?.status || "Not marked"}</Badge>
      </div>
      {r?.review_note && <p>Lecturer response: {r.review_note}</p>}
      {available && (
        <>
          <p>
            {s.active
              ? "Attendance is open. Complete the enabled checks below."
              : s.ended
                ? "Class has ended. You may submit a review request within seven days."
                : "Attendance is closed. Check the class and attendance times."}
          </p>
          {s.active && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const location = s.gps ? await gps() : undefined;
                  await api("checkin", { id: s.id, password, token, location });
                  await refresh();
                }, "Attendance recorded.");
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
              <button disabled={!!s.qr && !token}>Mark attendance</button>
            </form>
          )}
          <details>
            <summary>Having trouble? Request manual review</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await api("review", { id: s.id, reason });
                  await refresh();
                }, "Review request sent to your lecturer.");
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
              <button className="secondary">Submit request</button>
            </form>
          </details>
        </>
      )}
    </section>
  );
}
