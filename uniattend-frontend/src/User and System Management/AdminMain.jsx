import { useState } from "react";
import { Field } from "./FormElements";

export default function AdminMain({ accounts, userId, busy, save }) {
    const [search, setSearch] = useState("");
    const visible = accounts.filter((account) =>
        [account.name, account.email, account.idNumber, account.role]
            .some((value) => value?.toLowerCase().includes(search.trim().toLowerCase()))
    );

    return (
        <section className="panel">
            <h2>Accounts</h2>
            <Field label="Search by name, email, ID, or role">
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </Field>
            {visible.length === 0 && <p>No matching accounts.</p>}
            <div className="admin-table">
                <table>
                    <thead><tr><th>Name</th><th>Email</th><th>ID</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                    {visible.map((account) => (
                        <tr key={account.id}>
                            <td>{account.name}</td><td>{account.email}</td><td>{account.idNumber}</td>
                            <td>{account.id === userId ? "admin" : account.role}</td><td>{account.status}</td>
                            <td>
                                {account.id !== userId && ["student", "lecturer"].includes(account.role) && (
                                    <button type="button" className="secondary" disabled={busy} onClick={() => {
                                        const status = account.status === "Active" ? "Suspended" : "Active";
                                        save("account-status", { uid: account.id, status }, `Account status: ${status}.`);
                                    }}>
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
