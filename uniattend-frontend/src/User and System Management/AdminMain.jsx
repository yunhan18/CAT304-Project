import { useState } from "react";
import { Field } from "./FormElements";

export default function AdminMain({ accounts, userId, busy, save }) {
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const visible = accounts.filter((account) =>
        [
            account.name,
            account.email,
            account.department,
            account.idNumber,
            account.id === userId ? "admin" : account.role,
        ].some((value) => value?.toLowerCase().includes(query))
    );

    // Toggles between Active and Suspended; the backend rejects changes to your own account.
    function toggleStatus(account) {
        const status = account.status === "Active" ? "Suspended" : "Active";
        save("account-status", { uid: account.id, status }, `Account status: ${status}.`);
    }

    return (
        <section className="panel">
            <h2>Accounts</h2>
            <Field label="Search by Name, Email, School, ID, or Role">
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </Field>
            {visible.length === 0 && <p>No matching accounts.</p>}
            <div className="admin-table">
                <table>
                    <thead><tr><th>Name</th><th>Email</th><th>School/Faculty</th><th>ID</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                        {visible.map((account) => (
                            <tr key={account.id}>
                                <td>{account.name}</td><td>{account.email}</td><td>{account.department}</td><td>{account.idNumber}</td>
                                <td>{account.id === userId ? "admin" : account.role}</td><td>{account.status}</td>
                                <td>
                                    {/* Admins and the signed-in user cannot be suspended from here. */}
                                    {account.id !== userId && ["student", "lecturer"].includes(account.role) && (
                                        <button type="button" className="secondary" disabled={busy} onClick={() => toggleStatus(account)}>
                                            {account.status === "Active" ? "Suspend" : "Activate"}
                                        </button>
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
