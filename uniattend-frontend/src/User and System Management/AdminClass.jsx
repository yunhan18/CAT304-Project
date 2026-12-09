import { useState } from "react";
import { Field } from "./FormElements";

const empty = { course: "", date: "", start: "", end: "", room: "", until: "", frequency: "once" };

export default function AdminClass({ courses, sessions, requests, busy, save }) {
    const [form, setForm] = useState(empty);
    const [editing, setEditing] = useState(null);
    const [notes, setNotes] = useState({});

    function change(event) {
        setForm({ ...form, [event.target.name]: event.target.value });
    }

    async function submit(event) {
        event.preventDefault();
        const success = editing ? "Class updated." : ({ count }) => `Scheduled ${count} class(es).`;
        if (await save(editing ? "edit-class" : "class", { ...form, id: editing }, success)) {
            setForm(empty);
            setEditing(null);
        }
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
                <form className="admin-fields" onSubmit={submit}>
                    <Field label="Course">
                        <select name="course" value={form.course} onChange={change} required disabled={Boolean(editing)}>
                            <option value="">Select a course</option>
                            {courses.filter((course) => course.lecturer_id).map((course) => (
                                <option key={course.code} value={course.code}>{course.code} · {course.name}</option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Date"><input type="date" name="date" value={form.date} onChange={change} required /></Field>
                    <Field label="Start time"><input type="time" name="start" value={form.start} onChange={change} required /></Field>
                    <Field label="End time"><input type="time" name="end" value={form.end} onChange={change} required /></Field>
                    <Field label="Venue"><input name="room" value={form.room} onChange={change} required maxLength={150} /></Field>
                    {!editing && (
                        <>
                            <Field label="Repeat">
                                <select name="frequency" value={form.frequency} onChange={(event) =>
                                    setForm({ ...form, frequency: event.target.value, until: "" })}>
                                    <option value="once">Once</option>
                                    <option value="weekly">Weekly</option>
                                    <option value="monthly">Monthly (same calendar date)</option>
                                </select>
                            </Field>
                            {form.frequency !== "once" && (
                                <Field label="Repeat until">
                                    <input type="date" name="until" min={form.date} value={form.until} onChange={change} required />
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
                                <td>{session.cancelled ? "Cancelled" : session.editable ? (
                                    <>
                                        <button type="button" className="secondary" disabled={busy} onClick={() => {
                                            setEditing(session.id);
                                            setForm({ ...empty, course: session.course, date: session.date, start: session.start, end: session.end, room: session.room });
                                        }}>Edit</button>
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
