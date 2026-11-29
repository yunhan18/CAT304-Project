import { useState } from "react";
import {
    Search,
    ShieldCheck,
    ShieldOff,
    BookOpen,
    FileSpreadsheet,
    ArrowRight,
    CalendarClock
} from "lucide-react";

import {
    PageHeading,
    PanelHeading,
    Metric,
    Filters,
    EmptyState
} from "../components/PortalUI";

import { getAccountCourses } from "../utils/portal";

const ROLE_LABELS = {
    All: "All",
    student: "Student",
    lecturer: "Lecturer",
    admin: "Admin"
};

export default function AdminMain({
    accounts,
    enrollments = [],
    slotRequests = [],
    currentUserId,
    courses,
    onToggleStatus,
    navigate
}) {
    const [roleFilter, setRoleFilter] = useState("All");
    const [query, setQuery] = useState("");

    const activeCount = accounts.filter(acc => acc.status === "Active").length;
    const suspendedCount = accounts.filter(acc => acc.status !== "Active").length;
    const pendingRequests = slotRequests.filter(
        req => req.status === "Pending"
    ).length;

    const filtered = accounts.filter(acc => {
        const matchesRole =
            roleFilter === "All" ||
            acc.role === roleFilter.toLowerCase();

        const userCourses = getAccountCourses(acc, enrollments, courses);

        const searchable = [
            acc.name,
            acc.email,
            acc.idNumber,
            acc.department,
            acc.role,
            ...userCourses
        ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

        return (
            matchesRole &&
            searchable.includes(query.trim().toLowerCase())
        );
    });

    return (
        <div className="page">
            <PageHeading
                title="Administrator portal"
                subtitle="Manage user accounts, academic courses, and semester enrollments."
            />

            <div className="four-column">
                <Metric label="Total accounts" value={accounts.length} />
                <Metric label="Courses" value={courses.length} />
                <Metric
                    label="CSV enrollments"
                    value={enrollments.length}
                />
                <Metric
                    label="Pending slot requests"
                    value={pendingRequests}
                    tone={pendingRequests > 0 ? "orange-text" : ""}
                />
            </div>

            {navigate && (
                <div className="three-column">
                    <section className="panel admin-shortcut-card">
                        <div className="admin-shortcut-copy">
                            <div className="update-icon">
                                <BookOpen size={22} />
                            </div>
                            <div>
                                <h2>Courses & lecturers</h2>
                                <p className="muted">
                                    Create courses, semesters, and assign lecturers.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={() => navigate("Courses")}
                        >
                            Courses
                            <ArrowRight size={17} />
                        </button>
                    </section>

                    <section className="panel admin-shortcut-card">
                        <div className="admin-shortcut-copy">
                            <div className="update-icon">
                                <CalendarClock size={22} />
                            </div>
                            <div>
                                <h2>Class slots & requests</h2>
                                <p className="muted">
                                    Manage semester slots and lecturer requests.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={() => navigate("Class Slots")}
                        >
                            Slots
                            <ArrowRight size={17} />
                        </button>
                    </section>

                    <section className="panel admin-shortcut-card">
                        <div className="admin-shortcut-copy">
                            <div className="update-icon">
                                <FileSpreadsheet size={22} />
                            </div>
                            <div>
                                <h2>Student enrollments</h2>
                                <p className="muted">
                                    Upload semester CSV student rosters.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={() => navigate("Enrollments")}
                        >
                            CSV
                            <ArrowRight size={17} />
                        </button>
                    </section>
                </div>
            )}

            <section className="panel">
                <PanelHeading
                    title={`User accounts (${activeCount} active${suspendedCount ? `, ${suspendedCount} suspended` : ""})`}
                />

                <div className="toolbar">
                    <Filters
                        items={["All", "Student", "Lecturer", "Admin"]}
                        value={roleFilter}
                        onChange={setRoleFilter}
                    />

                    <label className="search-field">
                        <Search size={18} />
                        <input
                            placeholder="Search name, email, ID, or course"
                            aria-label="Search accounts"
                            value={query}
                            onChange={event => setQuery(event.target.value)}
                        />
                    </label>
                </div>

                <div className="table-scroll">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>ID Number</th>
                                <th>Name</th>
                                <th>Email</th>
                                <th>Role</th>
                                <th>Courses</th>
                                <th>Status</th>
                                <th>Action</th>
                            </tr>
                        </thead>

                        <tbody>
                            {filtered.map(acc => {
                                const isSelf = acc.id === currentUserId;
                                const isActive = acc.status === "Active";
                                const userCourses = getAccountCourses(
                                    acc,
                                    enrollments,
                                    courses
                                );

                                return (
                                    <tr key={acc.id}>
                                        <td>{acc.idNumber}</td>
                                        <td>
                                            <strong>{acc.name}</strong>
                                            <p className="muted">{acc.department}</p>
                                        </td>
                                        <td>{acc.email}</td>
                                        <td>
                                            <span className="category-tag">
                                                {ROLE_LABELS[acc.role] ?? acc.role}
                                            </span>
                                        </td>
                                        <td>
                                            {acc.role === "admin" ? (
                                                <span className="muted">All courses</span>
                                            ) : userCourses.length > 0 ? (
                                                <div className="tag-list">
                                                    {userCourses.map(code => (
                                                        <span
                                                            key={code}
                                                            className="course-pill"
                                                        >
                                                            {code}
                                                        </span>
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="muted">None assigned</span>
                                            )}
                                        </td>
                                        <td>
                                            <span
                                                className={`status ${isActive ? "present" : "absent"
                                                    }`}
                                            >
                                                {isActive ? (
                                                    <ShieldCheck size={15} />
                                                ) : (
                                                    <ShieldOff size={15} />
                                                )}
                                                {acc.status}
                                            </span>
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                className="secondary-button"
                                                disabled={isSelf}
                                                onClick={() => onToggleStatus(acc.id)}
                                                title={
                                                    isSelf
                                                        ? "You cannot suspend your own account"
                                                        : undefined
                                                }
                                            >
                                                {isSelf
                                                    ? "Current user"
                                                    : isActive
                                                        ? "Suspend"
                                                        : "Activate"}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {!filtered.length && (
                    <EmptyState message="No matching user accounts." />
                )}
            </section>
        </div>
    );
}

export { AdminMain, AdminMain as AdminDashboard };
