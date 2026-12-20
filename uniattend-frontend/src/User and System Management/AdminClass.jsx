import { useState } from "react";
import AdminSelect from "./AdminSelect";
import { Field } from "./FormElements";

const empty = { course: "", date: "", start: "", end: "", room: "", until: "", frequency: "once" };

const frequencyOptions = [
    { value: "once", label: "Once" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly (same calendar date)" },
];

export default function AdminClass({ courses, sessions, requests, busy, save }) {
    const [form, setForm] = useState(empty);
    const [editing, setEditing] = useState(null); // id of the class being edited, if any
    const [notes, setNotes] = useState({}); // review notes keyed by request id
    const [errors, setErrors] = useState({});
    // Only courses with a lecturer can have classes scheduled.
    const courseOptions = courses
        .filter((course) => course.lecturer_id || course.lecturer_second_half_id)
        .map((course) => ({ value: course.code, label: `${course.code} · ${course.name}` }));

    const clearError = (name) => setErrors((current) => ({ ...current, [name]: "" }));

    function change(event) {
        setForm({ ...form, [event.target.name]: event.target.value });
        clearError(event.target.name);
    }

    function validate() {
        const found = {};
        if (!form.course) found.course = "Course not selected.";
        if (!form.date) found.date = "Date not entered.";
        if (!form.start) found.start = "Start time not entered.";
        if (!form.end) found.end = "End time not entered.";
        else if (form.start && form.end <= form.start) found.end = "End time must be after the start time.";
        if (!form.room.trim()) found.room = "Venue not entered.";
        if (!editing && form.frequency !== "once" && !form.until) found.until = "Repeat end date not entered.";
        return found;
    }

    async function submit(event) {
        event.preventDefault();
        const found = validate();
        setErrors(found);
        if (Object.keys(found).length) return;

        const success = editing ? "Class updated." : ({ count }) => `Scheduled ${count} class(es).`;
        if (await save(editing ? "edit-class" : "class", { ...form, id: editing }, success)) {
            setForm(empty);
            setEditing(null);
        }
    }

    // Loads a session into the form for editing (the course cannot be changed).
    function startEdit(session) {
        setEditing(session.id);
        setForm({ ...empty, course: session.course, date: session.date, start: session.start, end: session.end, room: session.room });
    }

    return (
        <>
            <section className="panel">
                <h2>Lecturer change requests</h2>
                {!requests.length && <p>No schedule requests yet.</p>}
                {requests.map((request) => (
                    <article key={request.id} className="admin-roster-row">
                        <div>
                            <strong>{request.course} · {request.lecturer} · {request.status}</strong>
                            <p>{request.original.date}, {request.original.start}–{request.original.end} · {request.original.room}</p>
                            <p>Proposed: {request.proposal.date}, {request.proposal.start}–{request.proposal.end} · {request.proposal.room}</p>
                            <p>{request.reason}</p>
                            {request.note && <p>Review note: {request.note}</p>}
                        </div>
                        {/* Only pending requests can still be approved or declined. */}
                        {request.status === "Pending" && (
                            <div className="admin-actions">
                                <Field label="Review note">
                                    <input maxLength={500} value={notes[request.id] ?? ""}
                                           onChange={(event) => setNotes({ ...notes, [request.id]: event.target.value })} />
                                </Field>
                                {["Approved", "Declined"].map((decision) => (
                                    <button key={decision} type="button" disabled={busy} onClick={() =>
                                        save("review-schedule-request", { id: request.id, decision, note: notes[request.id] }, `Request ${decision.toLowerCase()}.`)
                                    }>{decision === "Approved" ? "Approve" : "Decline"}</button>
                                ))}
                            </div>
                        )}
                    </article>
                ))}
            </section>
            <section className="panel">
                <h2>{editing ? "Edit class" : "Schedule a class"}</h2>
                <p>The assigned lecturer can set up attendance verification and open check-in.</p>
                <form className="admin-fields" noValidate onSubmit={submit}>
                    <AdminSelect label="Course" options={courseOptions} value={form.course}
                                 error={errors.course} placeholder="Type to find a course..."
                                 disabled={Boolean(editing)}
                                 onChange={(course) => {
                                     setForm((current) => ({ ...current, course }));
                                     clearError("course");
                                 }} />
                    <Field label="Date" error={errors.date}>
                        <input type="date" name="date" aria-invalid={Boolean(errors.date)} value={form.date} onChange={change} />
                    </Field>
                    <Field label="Start time" error={errors.start}>
                        <input type="time" name="start" aria-invalid={Boolean(errors.start)} value={form.start} onChange={change} />
                    </Field>
                    <Field label="End time" error={errors.end}>
                        <input type="time" name="end" aria-invalid={Boolean(errors.end)} value={form.end} onChange={change} />
                    </Field>
                    <Field label="Venue" error={errors.room}>
                        <input name="room" aria-invalid={Boolean(errors.room)} value={form.room} onChange={change} maxLength={150} />
                    </Field>
                    {/* Recurrence only applies when creating, not when editing a single class. */}
                    {!editing && (
                        <>
                            <AdminSelect label="Repeat" options={frequencyOptions} value={form.frequency}
                                         onChange={(frequency) => setForm({ ...form, frequency, until: "" })} />
                            {form.frequency !== "once" && (
                                <Field label="Repeat until" error={errors.until}>
                                    <input type="date" name="until" min={form.date} aria-invalid={Boolean(errors.until)} value={form.until} onChange={change} />
                                </Field>
                            )}
                        </>
                    )}
                    <div className="admin-actions">
                        <button disabled={busy}>{editing ? "Save changes" : "Schedule"}</button>
                        {editing && <button type="button" className="secondary" onClick={() => { setEditing(null); setForm(empty); }}>Cancel edit</button>}
                    </div>
                </form>
            </section>
            <section className="panel">
                <h2>Classes from today</h2>
                {sessions.length === 0 && <p>No classes scheduled.</p>}
                <div className="admin-table">
                    <table>
                        <thead><tr><th>Course</th><th>Date</th><th>Time (MYT)</th><th>Venue</th><th>Action</th></tr></thead>
                        <tbody>
                        {sessions.map((session) => (
                            <tr key={session.id}>
                                <td>{session.course}</td><td>{session.date}</td><td>{session.start} – {session.end}</td><td>{session.room}</td>
                                {/* `editable` is false once the class or its attendance has started. */}
                                <td>{session.cancelled ? "Cancelled" : session.editable ? (
                                    <>
                                        <button type="button" className="secondary" disabled={busy} onClick={() => startEdit(session)}>Edit</button>
                                        <button type="button" className="secondary" disabled={busy} onClick={() => {
                                            if (window.confirm(`Cancel ${session.course} on ${session.date} at ${session.start}?`)) {
                                                save("cancel-class", { id: session.id }, "Class cancelled.");
                                            }
                                        }}>Cancel class</button>
                                    </>
                                ) : "Started"}</td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </>
    );
}
