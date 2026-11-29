import {
    ScanFace,
    GraduationCap,
    Presentation,
    ArrowUpRight,
    CalendarDays,
    ClipboardCheck,
    LogIn
} from "lucide-react";

function PortalOption({ icon: Icon, title, description, onClick, type }) {
    return (
        <button
            className={`portal-option ${type}`}
            onClick={onClick}
        >
            <div className="portal-option-top">
                <div className="portal-option-icon">
                    <Icon size={28} />
                </div>

                <ArrowUpRight size={24} />
            </div>

            <h2>{title}</h2>
            <p>{description}</p>

            <span className="portal-enter">
                Sign in to portal
                <ArrowUpRight size={17} />
            </span>
        </button>
    );
}

export default function Home({ onEnter }) {
    return (
        <div className="landing">
            <header className="landing-header">
                <div className="landing-brand">
                    <div className="brand-icon">
                        <ScanFace size={26} />
                    </div>
                    UniAttend
                </div>

                <button
                    type="button"
                    className="landing-sign-in"
                    onClick={() => onEnter()}
                >
                    <LogIn size={17} />
                    Sign in
                </button>
            </header>

            <main className="landing-main">
                <section className="landing-hero">
                    <div className="landing-copy">
                        <h1>
                            Your campus.
                            <br />
                            <span>Connected.</span>
                        </h1>

                        <p>
                            A smarter way to manage your classes,
                            track attendance and stay connected.
                            Everything you need, in one workspace.
                        </p>
                    </div>

                    <div className="digital-visual" aria-hidden="true">
                        <div className="orbit orbit-one" />
                        <div className="orbit orbit-two" />
                        <div className="orbit orbit-three" />

                        <div className="scan-core">
                            <ScanFace size={78} strokeWidth={1.2} />
                            <div className="scan-line" />
                        </div>

                        <div className="floating-label floating-top">
                            <CalendarDays size={24} />
                            Class schedules
                        </div>

                        <div className="floating-label floating-bottom">
                            <ClipboardCheck size={24} />
                            Digital attendance
                        </div>
                    </div>
                </section>

                <section className="portal-selection">
                    <h2>Choose your portal</h2>

                    <div className="portal-options">
                        <PortalOption
                            icon={GraduationCap}
                            title="Student"
                            description="Access your timetable, attendance history and important class updates."
                            type="student-option"
                            onClick={() => onEnter("student")}
                        />

                        <PortalOption
                            icon={Presentation}
                            title="Lecturer"
                            description="Manage your teaching schedule, student attendance and announcements."
                            type="lecturer-option"
                            onClick={() => onEnter("lecturer")}
                        />
                    </div>
                </section>
            </main>

            <footer className="landing-footer">
                © {new Date().getFullYear()} UniAttend
            </footer>
        </div>
    );
}