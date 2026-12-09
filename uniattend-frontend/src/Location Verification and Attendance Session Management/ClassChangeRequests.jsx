import { useEffect, useRef, useState } from "react";
import { api } from "../User and System Management/api";
import { Field } from "../User and System Management/FormElements";

const empty = { sessionId: "", date: "", start: "", end: "", room: "", reason: "" };

export default function ClassChangeRequests({ sessions }) {
    const [form, setForm] = useState(empty);
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const submitting = useRef(false);

    useEffect(() => {
        let active = true;
        api("schedule-requests").then((rows) => {
            if (active) setRequests(rows);
        }).catch((failure) => {
            if (active) setError(failure.message);
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, []);

    const upcoming = sessions.filter((session) =>
        !session.cancelledAt && !session.attendanceOpened &&
        Date.parse(`${session.date}T${session.start}:00+08:00`) > Date.now());
    const validSession = upcoming.some((session) => session.id === form.sessionId);

    function change(event) {
        setForm({ ...form, [event.target.name]: event.target.value });
    }

    async function submit(path, payload, success) {
        if (submitting.current) return;
        submitting.current = true;
        setBusy(true);
        setError("");
        setMessage("");
        try {
            await api(path, payload);
            setMessage(success);
            if (path === "schedule-requests") setForm(empty);
            setRequests(await api("schedule-requests"));
        } catch (failure) {
            setError(failure.message);
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    }

    return (
        <section className="panel">
            <h2>Request a class change</h2>
            <p>Choose an upcoming class. Its current time and venue stay in place until an admin approves the request.</p>
            {error && <p role="alert" className="notice">{error}</p>}
            {message && <p role="status">{message}</p>}
            <form className="class-request-form" onSubmit={(event) => {
                event.preventDefault();
                submit("schedule-requests", form, "Request sent for admin review.");
            }}>
                <Field label="Class">
                    <select required value={form.sessionId} onChange={(event) => {
                        const session = upcoming.find((item) => item.id === event.target.value);
                        setForm(session ? {
                            ...empty, sessionId: session.id, date: session.date,
                            start: session.start, end: session.end, room: session.room,
                        } : empty);
                    }}>
                        <option value="">Select an upcoming class</option>
                        {upcoming.map((session) => (
                            <option key={session.id} value={session.id}>
                                {session.course} · {session.date} · {session.start}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field label="Proposed date"><input type="date" name="date" value={form.date} onChange={change} required /></Field>
                <Field label="Proposed start"><input type="time" name="start" value={form.start} onChange={change} required /></Field>
                <Field label="Proposed end"><input type="time" name="end" value={form.end} onChange={change} required /></Field>
                <Field label="Proposed venue"><input name="room" value={form.room} onChange={change} maxLength={150} required /></Field>
                <Field label="Reason"><textarea name="reason" value={form.reason} onChange={change} maxLength={500} required /></Field>
                <div><button disabled={busy || loading || !validSession}>Send request</button></div>
            </form>
            <div className="section-heading">
                <h2>My requests</h2>
                <button type="button" className="secondary" disabled={busy || loading} onClick={async () => {
                    setLoading(true);
                    setError("");
                    try {
                        setRequests(await api("schedule-requests"));
                    } catch (failure) {
                        setError(failure.message);
                    } finally {
                        setLoading(false);
                    }
                }}>Refresh</button>
            </div>
            {loading && <p role="status">Loading requests…</p>}
            {!loading && requests.length === 0 && <p>No requests yet.</p>}
            {requests.map((request) => (
                <article key={request.id} className="session-row">
                    <div>
                        <strong>{request.course} · {request.status}</strong>
                        <p>{request.proposal.date}, {request.proposal.start}–{request.proposal.end} · {request.proposal.room}</p>
                        {request.note && <p>Review note: {request.note}</p>}
                    </div>
                    {request.status === "Pending" && (
                        <button type="button" className="secondary" disabled={busy} onClick={() =>
                            submit("schedule-requests/withdraw", { id: request.id }, "Request withdrawn.")
                        }>Withdraw</button>
                    )}
                </article>
            ))}
        </section>
    );
}
