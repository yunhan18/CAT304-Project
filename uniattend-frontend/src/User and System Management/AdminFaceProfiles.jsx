import { useState } from "react";

import { Field } from "./FormElements";


// Facial registration status labels
const statusLabels = {

    registered: "Registered",

    "not-registered": "Not registered",

    legacy: "Old testing profile"

};


export default function AdminFaceProfiles({

    students,

    onRefresh,

    busy,

    save

}) {

    const [search, setSearch] = useState("");

    const [resetTarget, setResetTarget] = useState(null);

    const [resetReason, setResetReason] = useState("");

    const query = search.trim().toLowerCase();


    const visible = students.filter(student =>

        [

            student.name,

            student.idNumber,

            student.accountStatus,

            statusLabels[student.faceStatus]

        ].some(value =>

            String(value ?? "")
                .toLowerCase()
                .includes(query)

        )

    );

// Submit confirmed administrator facial profile reset
async function handleReset(event) {

    event.preventDefault();

    if (

        !resetTarget ||

        busy ||

        resetReason.trim().length < 5 ||

        resetReason.trim().length > 500

    ) {

        return;
    }

    const success = await save(

        "face-profile-reset",

        {

            uid: resetTarget.id,

            reason: resetReason.trim(),

            confirm: true

        },

        "Facial profile reset successfully."

    );

    if (success) {

        setResetTarget(null);

        setResetReason("");
    }
}


    return (

        <section className="panel">

            <div className="section-heading">

                <h2>Facial Registration Management</h2>

                <button
                    type="button"
                    className="secondary"
                    isabled={busy}
                    onClick={onRefresh}
                >
                    Refresh
                </button>

            </div>

            <p>
                View the facial registration status
                of student accounts.
            </p>

            <Field label="Search by name, matric number or status">

                <input
                    type="search"
                    value={search}
                    onChange={event =>
                        setSearch(event.target.value)
                    }
                    placeholder="Search students..."
                />

            </Field>

            {resetTarget && (

                <form
                    className="admin-face-reset-panel"
                    onSubmit={handleReset}
                >

                    <h3>Confirm Facial Profile Reset</h3>

                    <p>

                        Student: <strong>{resetTarget.name}</strong>

                        {" "}({resetTarget.idNumber})

                    </p>

                    <p>
                        The student's registered facial embedding
                        will be permanently removed.
                    </p>

                    <p>
                        Existing attendance records and account details
                        will not be affected. The student will need to
                        register their face again.
                    </p>

                    <Field label="Reason for reset">

                        <textarea

                            required

                            minLength={5}

                            maxLength={500}

                            disabled={busy}

                            value={resetReason}

                            placeholder="Enter the reason for resetting this facial profile..."

                            onChange={event =>
                                setResetReason(event.target.value)
                            }

                        />

                    </Field>

                    <p className="ua-muted">
                        The reset reason will be recorded in the system
                        audit log. Do not include unnecessary sensitive
                        personal information.
                    </p>

                    <div className="admin-actions">

                        <button

                            type="submit"

                            className="admin-face-reset-button"

                            disabled={
                                busy ||
                                resetReason.trim().length < 5
                            }

                        >

                            {busy
                                ? "Resetting..."
                                : "Confirm Reset"}

                        </button>

                        <button

                            type="button"

                            className="secondary"

                            disabled={busy}

                            onClick={() => {

                                setResetTarget(null);

                                setResetReason("");

                            }}

                        >

                            Cancel

                        </button>

                    </div>

                </form>

            )}

            {visible.length === 0 && (

                <p>No matching student accounts.</p>

            )}

            <div className="admin-table">

                <table>

                    <thead>

                        <tr>

                            <th>Name</th>

                            <th>Matric number</th>

                            <th>Account status</th>

                            <th>Facial registration</th>

                            <th>Action</th>

                        </tr>

                    </thead>

                    <tbody>

                        {visible.map(student => (

                            <tr key={student.id}>

                                <td>{student.name}</td>

                                <td>{student.idNumber}</td>

                                <td>{student.accountStatus}</td>

                                <td>

                                    <span
                                        className={
                                            "admin-face-status " +
                                            student.faceStatus
                                        }
                                    >

                                        {statusLabels[
                                            student.faceStatus
                                        ] ?? "Unknown"}

                                    </span>

                                </td>

                                <td>

                                    {["registered", "legacy"].includes(
                                        student.faceStatus
                                    ) ? (

                                        <button

                                            type="button"

                                            className="secondary"

                                            disabled={busy}

                                            onClick={() => {

                                                setResetTarget(student);

                                                setResetReason("");

                                            }}

                                        >

                                            Reset Profile

                                        </button>

                                    ) : (

                                        <span>—</span>

                                    )}

                                </td>

                            </tr>

                        ))}

                    </tbody>

                </table>

            </div>

        </section>

    );
}