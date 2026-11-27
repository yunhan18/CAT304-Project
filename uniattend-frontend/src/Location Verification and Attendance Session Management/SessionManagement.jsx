import { useState } from "react";
import { Badge, Field } from "../User and System Management/FormElements";
import { api } from "../User and System Management/api";
import { gps } from "./location";

function defaultSchedule() {
  const quarterHour = 15 * 60 * 1000;
  // Represent Malaysia wall time as UTC so the defaults work in any browser timezone.
  const campusNow = Math.floor((Date.now() + 8 * 3600000) / quarterHour) * quarterHour;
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
    closes: time(15),
  };
}

export function SessionForm({
  courses, existing, onClose, onSaved, feedback, busy, run, refresh,
}) {
  const [v, setV] = useState(() =>
    existing
      ? { ...existing, regeneratePassword: false }
      : {
          course: courses[0]?.code,
          ...defaultSchedule(),
          room: "",
          enabled: true,
          qr: false,
          gps: false,
          pw: false,
          lat: "",
          lon: "",
          radius: 100,
          regeneratePassword: false,
        },
  );
  const set = (key, value) => setV((p) => ({ ...p, [key]: value }));
  function setTime(key, value) {
    setV((previous) => {
      const next = { ...previous, [key]: value };
      if ((key === "start" || key === "end") && next.start && next.start < next.end) {
        if (next.opens < next.start || next.opens >= next.end) next.opens = next.start;
        if (next.closes > next.end || next.closes <= next.opens) next.closes = next.end;
      }
      return next;
    });
  }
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
            {existing ? "Edit class" : "Schedule a class"}
          </h2>
          <button className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
        {feedback}
        <p>
          Use Malaysia time (UTC+8). Set the attendance open and close times within the class hours.
          All enabled checks are required together.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const saved = await api("session", v);
              const refreshFailed = await refresh().then(() => false, () => true);
              onSaved(saved.id);
              return { ...saved, refreshFailed };
            }, (saved) => {
              const message = saved.password
                ? `Class saved. Session password: ${saved.password}`
                : existing ? "Class saved." : "Class and attendance session added.";
              return saved.refreshFailed ? message + " Refresh to reload your classes." : message;
            });
          }}
        >
          <div className="form-grid">
            <Field label="Course">
              <select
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
                  required
                  value={v[k]}
                  onChange={(e) => setTime(k, e.target.value)}
                />
              </Field>
            ))}
            <Field label="Room / venue">
              <input
                required
                maxLength={150}
                value={v.room}
                onChange={(e) => set("room", e.target.value)}
              />
            </Field>
          </div>
          <h3>Attendance settings</h3>
          {[
            ["enabled", "Enable attendance during the window"],
            ["qr", "Require QR code"],
            ["gps", "Require GPS location"],
            ["pw", "Require session password"],
          ].map(([k, l]) => (
            <label className="check" key={k}>
              <input
                type="checkbox"
                checked={!!v[k]}
                onChange={(e) => set(k, e.target.checked)}
              />
              {l}
            </label>
          ))}
          {!!v.pw && (existing?.pw ? (
            <label className="check">
              <input type="checkbox" checked={v.regeneratePassword}
                onChange={(e) => set("regeneratePassword", e.target.checked)} />
              Generate a new six-character password
            </label>
          ) : <p>A random six-character password appears after you save.</p>)}
          {!!v.gps && (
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
          <button disabled={busy}>Save class</button>
        </form>
      </section>
    </div>
  );
}
export function RecordRow({ r, s, run, refresh }) {
  const [status, setStatus] = useState("Present"),
    [note, setNote] = useState("");
  return (
    <tr>
      <td>
        <strong>{r.name}</strong>
        <small>{r.student}</small>
      </td>
      <td>
        <Badge>{r.status}</Badge>
        {r.reason && <p>{r.reason}</p>}
        {r.review_note && <small>{r.review_note}</small>}
      </td>
      <td>
        <form
          className="record-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("record", {
                id: s.id,
                student: r.student,
                status,
                note,
              });
              setNote("");
              await refresh();
            }, "Record updated.");
          }}
        >
          <select
            aria-label={"Status for " + r.name}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {["Present", "Absent", "Excused"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <input
            required
            aria-label={"Correction reason for " + r.name}
            placeholder="Review / correction reason"
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
          />
          <button>Save</button>
        </form>
      </td>
    </tr>
  );
}
