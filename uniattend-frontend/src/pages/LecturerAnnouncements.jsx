import { useState } from "react";

import {
    Send,
    Users,
    Pencil,
    Save,
    X,
    CheckCircle2
} from "lucide-react";

import { formatDate } from "../utils/portal";

import {
    PageHeading,
    PanelHeading,
    EmptyState
} from "../components/PortalUI";


const categories = [
    "Announcement",
    "Class Update",
    "Class Reminder",
    "Assignment"
];

const updateTypes = [
    "Venue change",
    "Class cancellation",
    "Rescheduled class",
    "Other update"
];


function emptyForm(courses) {
    return {
        course: courses[0]?.code ?? "",
        category: "Announcement",
        updateType: "Venue change",
        title: "",
        message: ""
    };
}


export default function LecturerAnnouncements({
                                                  courses,
                                                  announcements,
                                                  onSave
                                              }) {
    const [form, setForm] = useState(
        () => emptyForm(courses)
    );

    const [editingId, setEditingId] = useState(null);
    const [feedback, setFeedback] = useState(null);

    const editing = editingId !== null;
    const selectedCourse = courses.some(item => item.code === form.course)
        ? form.course
        : (courses[0]?.code ?? "");

    function updateField(key, value) {
        setForm(previous => ({
            ...previous,
            [key]: value
        }));
    }

    function editAnnouncement(item) {
        setEditingId(item.id);

        setForm({
            course: item.course,
            category: item.category,
            updateType: item.updateType ?? "Venue change",
            title: item.title,
            message: item.message
        });

        setFeedback(null);

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    function resetForm() {
        setEditingId(null);
        setForm(emptyForm(courses));
        setFeedback(null);
    }

    function handleSubmit(event) {
        event.preventDefault();

        const saved = onSave({
            ...form,
            course: selectedCourse,

            updateType: form.category === "Class Update"
                ? form.updateType
                : null
        }, editingId);

        if (!saved) {
            setFeedback({
                success: false,
                message: "Unable to save announcement."
            });

            return;
        }

        resetForm();

        setFeedback({
            success: true,
            message: editing
                ? "Announcement updated successfully."
                : "Announcement published successfully."
        });
    }


    return (
        <div className="page">
            <PageHeading
                title="Announcements"
                subtitle="Communicate important updates to your students."
            />

            <div className="announcement-layout">
                <section className="panel">
                    <div className="panel-heading">
                        <h2>
                            {editing
                                ? "Edit announcement"
                                : "Create announcement"}
                        </h2>

                        {editing && (
                            <button
                                className="icon-button"
                                onClick={resetForm}
                                aria-label="Cancel editing"
                            >
                                <X size={19} />
                            </button>
                        )}
                    </div>

                    <form
                        className="announcement-form"
                        onSubmit={handleSubmit}
                    >
                        <label className="field">
                            <span>Course</span>

                            <select
                                value={selectedCourse}
                                onChange={event =>
                                    updateField(
                                        "course",
                                        event.target.value
                                    )
                                }
                                required
                            >
                                {courses.map(course => (
                                    <option
                                        key={course.code}
                                        value={course.code}
                                    >
                                        {course.code} — {course.name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="field">
                            <span>Announcement type</span>

                            <select
                                value={form.category}
                                onChange={event =>
                                    updateField(
                                        "category",
                                        event.target.value
                                    )
                                }
                            >
                                {categories.map(item => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                        </label>

                        {form.category === "Class Update" && (
                            <label className="field">
                                <span>Class update type</span>

                                <select
                                    value={form.updateType}
                                    onChange={event =>
                                        updateField(
                                            "updateType",
                                            event.target.value
                                        )
                                    }
                                >
                                    {updateTypes.map(item => (
                                        <option
                                            key={item}
                                            value={item}
                                        >
                                            {item}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}

                        <label className="field">
                            <span>Title</span>

                            <input
                                value={form.title}
                                maxLength={120}
                                placeholder="Announcement title"
                                onChange={event =>
                                    updateField(
                                        "title",
                                        event.target.value
                                    )
                                }
                                required
                            />
                        </label>

                        <label className="field">
                            <span>Message</span>

                            <textarea
                                value={form.message}
                                maxLength={2000}
                                rows={7}
                                placeholder="Write your announcement..."
                                onChange={event =>
                                    updateField(
                                        "message",
                                        event.target.value
                                    )
                                }
                                required
                            />

                            <small className="character-count">
                                {form.message.length}/2000
                            </small>
                        </label>

                        <div className="recipient-box">
                            <Users size={23} />

                            <div>
                                <strong>Recipients</strong>

                                <p>
                                    Students enrolled in {selectedCourse || "selected course"}
                                </p>
                            </div>
                        </div>

                        {feedback && (
                            <p
                                className={`feedback ${
                                    feedback.success ? "" : "error"
                                }`}
                                role="status"
                            >
                                {feedback.message}
                            </p>
                        )}

                        <button
                            type="submit"
                            className="primary-button full-width"
                            disabled={!courses.length}
                        >
                            {editing
                                ? <Save size={18} />
                                : <Send size={18} />}

                            {editing
                                ? "Save changes"
                                : "Publish announcement"}
                        </button>

                        {editing && (
                            <button
                                type="button"
                                className="secondary-button full-width"
                                onClick={resetForm}
                            >
                                Cancel editing
                            </button>
                        )}
                    </form>
                </section>

                <section className="panel">
                    <PanelHeading
                        title="Published announcements"
                    />

                    {!announcements.length && (
                        <EmptyState
                            message="No published announcements."
                        />
                    )}

                    {announcements.map(item => (
                        <article
                            className={`published-item ${
                                editingId === item.id
                                    ? "editing-announcement"
                                    : ""
                            }`}
                            key={item.id}
                        >
                            <div className="message-meta">
                                <span className="category-tag">
                                    {item.updateType ?? item.category}
                                </span>

                                <span>
                                    {formatDate(item.createdAt)}
                                </span>
                            </div>

                            <h3>{item.title}</h3>

                            <p className="muted">{item.course}</p>

                            <p className="message-body">
                                {item.message}
                            </p>

                            {item.updatedAt && (
                                <p className="muted">
                                    Edited {formatDate(item.updatedAt)}
                                </p>
                            )}

                            <div className="announcement-actions">
                                <span className="published-status">
                                    <CheckCircle2 size={17} />
                                    Published
                                </span>

                                <button
                                    className="secondary-button"
                                    onClick={() =>
                                        editAnnouncement(item)
                                    }
                                >
                                    <Pencil size={16} />
                                    Edit
                                </button>
                            </div>
                        </article>
                    ))}
                </section>
            </div>
        </div>
    );
}