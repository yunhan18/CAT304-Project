import { useState } from "react";
import { Badge, Field } from "../User and System Management/FormElements";
import { api } from "../User and System Management/api";
import { campusWallTime } from "../User and System Management/campusTime";
import { gps } from "./location";

const weekdays = [
  [1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"],
  [5, "Friday"], [6, "Saturday"], [0, "Sunday"],
];

function defaultSchedule() {
  const quarterHour = 15 * 60 * 1000;
  // Represent Malaysia wall time as UTC so the defaults work in any browser timezone.
  const campusNow = Math.floor(campusWallTime() / quarterHour) * quarterHour;
  const current = new Date(campusNow);
  const startAt = current.getUTCHours() === 23
    ? Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate() + 1, 9)
    : campusNow;
  const time = (offset) => new Date(startAt + offset * 60000).toISOString().slice(11, 16);
  return {
    date: new Date(startAt).toISOString().slice(0, 10),
    start: time(0),
    end: time(60),
    opens: time(0),
    closes: time(60),
  };
}

export function SessionForm({
  courses, existing, onClose, onSaved, feedback, busy, run, refresh,
}) {
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatUntil, setRepeatUntil] = useState("");
  const [repeatDays, setRepeatDays] = useState([]);
  const [v, setV] = useState(() =>
    existing
      ? existing
      : {
          course: courses[0]?.code,
          ...defaultSchedule(),
          room: "",
          enabled: true,
          noRestriction: false,
          qr: false,
          qrMode: "30",
          gps: false,
          pw: false,
          face: false,
          lat: "",
          lon: "",
          radius: 100,
        },
  );
  function set(key, value) {
    setV((previous) => ({
      ...previous,
      [key]: value,
      ...(key === "start" && previous.opens === previous.start ? { opens: value } : {}),
      ...(key === "end" && previous.closes === previous.end ? { closes: value } : {}),
      ...(key === "noRestriction" && value ? { qr: false, gps: false, pw: false, face: false } : {}),
    }));
  }
  const classStarted = !!existing &&
    Date.now() >= Date.parse(`${existing.date}T${existing.start}:00+08:00`);
  return (
    <div className="modal-backdrop">
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-title"
      >
        <div className="section-heading">
          <h2 id="session-title">
            {existing ? "Edit attendance session" : "Schedule a class"}
          </h2>
          <button className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
        {feedback}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const saved = await api("session", repeatWeekly
                ? { ...v, repeat: { until: repeatUntil, weekdays: repeatDays } }
                : v);
              onSaved(saved.id);
              try {
                await refresh();
              } catch {
                throw new Error("Could not reload your classes. Use Refresh to try again.");
              }
            });
          }}
        >
          <div className="form-grid">
            <Field label="Course">
              <select
                disabled={!!existing}
                value={v.course}
                onChange={(e) => set("course", e.target.value)}
              >
                {courses.map((c) => (
                  <option key={c.code}>{c.code}</option>
                ))}
              </select>
            </Field>
            <Field label="Date">
              <input
                type="date"
                disabled={classStarted}
                required
                value={v.date}
                onChange={(e) => set("date", e.target.value)}
              />
            </Field>
            {[
              ["start", "Class starts"],
              ["end", "Class ends"],
              ["opens", "Attendance opens"],
              ["closes", "Attendance closes"],
            ].map(([k, l]) => (
              <Field key={k} label={l}>
                <input
                  type="time"
                  disabled={classStarted && k === "start"}
                  required
                  value={v[k]}
                  onChange={(e) => set(k, e.target.value)}
                />
              </Field>
            ))}
            <Field label="Room / venue">
              <input
                required
                maxLength={150}
                disabled={classStarted}
                value={v.room}
                onChange={(e) => set("room", e.target.value)}
              />
            </Field>
          </div>
          {!existing && (
            <label className="check">
              <input type="checkbox" checked={repeatWeekly} onChange={(e) => setRepeatWeekly(e.target.checked)} />
              Repeat weekly
            </label>
          )}
          {repeatWeekly && (
            <fieldset>
              <legend>Weekly schedule</legend>
              <Field label="Repeat through">
                <input type="date" required min={v.date} value={repeatUntil}
                  onChange={(e) => setRepeatUntil(e.target.value)} />
              </Field>
              {weekdays.map(([day, label]) => (
                <label className="check" key={day}>
                  <input type="checkbox" checked={repeatDays.includes(day)}
                    onChange={(e) => setRepeatDays((days) => e.target.checked
                      ? [...days, day]
                      : days.filter((selected) => selected !== day))} />
                  {label}
                </label>
              ))}
            </fieldset>
          )}
          {existing?.seriesId && <p>Changes apply only to this class.</p>}
          <div className="section-heading attendance-settings-heading">
            <h3>Attendance settings</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={!!v.enabled}
                onChange={(e) => set("enabled", e.target.checked)}
              />
              Open attendance automatically
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={!!v.noRestriction}
              onChange={(e) => set("noRestriction", e.target.checked)}
            />
            No restriction
          </label>
          {[
            ["qr", "Require QR code"],
            ["gps", "Require GPS location"],
            ["pw", "Require session password"],
          ].map(([k, l]) => (
            <div key={k}>
              <label className={v.noRestriction ? "check muted" : "check"}>
                <input
                  type="checkbox"
                  checked={!!v[k]}
                  disabled={!!v.noRestriction}
                  onChange={(e) => set(k, e.target.checked)}
                />
                {l}
              </label>
              {k === "qr" && v.qr && (
                <Field label="QR code refresh">
                  <select value={v.qrMode ?? "30"} onChange={(e) => set("qrMode", e.target.value)}>
                    <option value="fixed">Fixed</option>
                    <option value="15">Every 15 seconds</option>
                    <option value="30">Every 30 seconds</option>
                  </select>
                </Field>
              )}
              {k === "gps" && v.gps && (
                <>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      run(async () => {
                        const p = await gps();
                        setV((v) => ({ ...v, lat: p.latitude, lon: p.longitude }));
                      })
                    }
                  >
                    Use my location as classroom centre
                  </button>
                  <div className="form-grid">
                    {[
                      ["lat", "Latitude", -90, 90],
                      ["lon", "Longitude", -180, 180],
                      ["radius", "Allowed radius (metres)", 10, 5000],
                    ].map(([k, l, min, max]) => (
                      <Field key={k} label={l}>
                        <input
                          type="number"
                          step="any"
                          min={min}
                          max={max}
                          required
                          value={v[k] ?? ""}
                          onChange={(e) => set(k, e.target.value)}
                        />
                      </Field>
                    ))}
                  </div>
                </>
              )}
            </div>
          ))}
          {!!v.pw && <p>The session password appears in class details when attendance opens.</p>}
          <label className={v.noRestriction ? "check muted" : "check"}>
            <input type="checkbox" checked={!!v.face} disabled={!!v.noRestriction} onChange={(e) => set("face", e.target.checked)} />
            Require facial verification
          </label>
          <button disabled={busy || (repeatWeekly && repeatDays.length === 0)}>
            {repeatWeekly ? "Save weekly classes" : "Save class"}
          </button>
        </form>
      </section>
    </div>
  );
}
const correctionStatuses = ["Present", "Absent", "Excused"];

export function RecordRow({ r, s, run, refresh }) {
  const [draftStatus, setDraftStatus] = useState(null),
    [note, setNote] = useState("");
  const status = draftStatus ?? r.status;
  const canSave = correctionStatuses.includes(status);
  const faceResult = r.faceVerification;
  const faceResultTime =
    faceResult?.verifiedAt ??
    faceResult?.attemptedAt;
  return (
    <tr>
      <td>
        <strong>{r.name}</strong>
        <small>{r.student}</small>
      </td>
      <td>

        <Badge>{r.status}</Badge>

        {(s.face || faceResult) && (

          <div className="attendance-face-result">

            {faceResult?.status === "Verified" ? (

                <span className="attendance-face-verified">
                    Face verified
                </span>

            ) : faceResult?.status === "Not verified" ? (

                <span className="attendance-face-unverified">
                    Face verification unsuccessful
                </span>

            ) : (

                <small>
                    Facial verification not recorded
                </small>

            )}

            {Number.isFinite(faceResultTime) && (

                <small>

                    {new Date(
                        faceResultTime * 1000
                    ).toLocaleString("en-MY", {
                        timeZone: "Asia/Kuala_Lumpur"
                    })}

                </small>

            )}

          </div>

        )}

        {r.reason && <p>{r.reason}</p>}

        {r.review_note && <small>{r.review_note}</small>}

      </td>
      <td>
        <form
          className="record-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSave) return;
            run(async () => {
              await api("record", {
                id: s.id,
                student: r.student,
                status,
                note,
              });
              setNote("");
              await refresh();
              setDraftStatus(null);
            });
          }}
        >
          <select
            aria-label={"Status for " + r.name}
            value={status}
            onChange={(e) => setDraftStatus(e.target.value)}
          >
            {!correctionStatuses.includes(r.status) && <option disabled>{r.status}</option>}
            {correctionStatuses.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <input
            aria-label={"Correction reason for " + r.name}
            placeholder="Reason (optional)"
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
          />
          <button disabled={!canSave}>Save</button>
        </form>
      </td>
    </tr>
  );
}
