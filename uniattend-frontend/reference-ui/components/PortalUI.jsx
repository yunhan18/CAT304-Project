import {
    ArrowRight,
    CheckCircle2,
    XCircle,
    Clock3,
    MinusCircle,
    CalendarDays
} from "lucide-react";

import { formatRate } from "../utils/portal";

export function PageHeading({ title, subtitle, children }) {
    return (
        <div className="page-heading">
            <div>
                <h1>{title}</h1>
                {subtitle && <p>{subtitle}</p>}
            </div>

            {children}
        </div>
    );
}

export function PanelHeading({ title, action, onClick }) {
    return (
        <div className="panel-heading">
            <h2>{title}</h2>

            {action && (
                <button className="text-button" onClick={onClick}>
                    {action}
                    <ArrowRight size={17} />
                </button>
            )}
        </div>
    );
}

export function Metric({ label, value, tone = "" }) {
    return (
        <section className={`panel metric-card ${tone}`}>
            <span>{label}</span>
            <strong>{value}</strong>
        </section>
    );
}

export function RateBar({ rate, warning = false }) {
    return (
        <div className="rate-bar">
            <strong>{formatRate(rate)}</strong>

            <div className="progress-track">
                <div
                    className={`progress-fill ${warning ? "warning" : ""}`}
                    style={{ width: `${rate ?? 0}%` }}
                />
            </div>
        </div>
    );
}

export function Status({ value }) {
    const icons = {
        "Present": CheckCircle2,
        "Absent": XCircle,
        "Pending Review": Clock3,
        "Not marked": MinusCircle
    };

    const Icon = icons[value] ?? MinusCircle;

    const style = value.toLowerCase().replaceAll(" ", "-");

    return (
        <span className={`status ${style}`}>
            <Icon size={15} />
            {value}
        </span>
    );
}

export function LiveBadge() {
    return (
        <span className="live-badge">
            <i className="live-dot" />
            In progress
        </span>
    );
}

export function EmptyState({ message }) {
    return (
        <div className="empty-state">
            <CalendarDays size={32} />
            <p>{message}</p>
        </div>
    );
}

export function Filters({ items, value, onChange }) {
    return (
        <div className="filters">
            {items.map(item => (
                <button
                    key={item}
                    className={`filter ${value === item ? "active" : ""}`}
                    onClick={() => onChange(item)}
                    aria-pressed={value === item}
                >
                    {item}
                </button>
            ))}
        </div>
    );
}