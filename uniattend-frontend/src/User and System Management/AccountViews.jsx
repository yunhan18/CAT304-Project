import { GraduationCap } from "lucide-react";
import { Field } from "./FormElements";
import { api } from "./api";

export function SignInView({ banner, busy, login, setLogin, onSubmit }) {
  return (
    <main className="login">
      <section className="login-story">
        <GraduationCap size={52} />
        <h1>
          Every class.
          <br />
          Every student.
          <br />
          <em>Accounted for.</em>
        </h1>
        <p>Your courses, timetable and attendance in one place.</p>
      </section>
      <section className="login-card">
        <div className="brand">
          <GraduationCap /> UniAttend
        </div>
        <h2>Welcome back</h2>
        <p>Sign in to your student or lecturer account.</p>
        {banner}
        <form onSubmit={onSubmit}>
          <Field label="Email">
            <input
              type="email"
              autoComplete="username"
              required
              value={login.email}
              onChange={(e) => setLogin({ ...login, email: e.target.value })}
            />
          </Field>
          <Field label="Password">
            <input
              type="password"
              autoComplete="current-password"
              required
              value={login.password}
              onChange={(e) =>
                setLogin({ ...login, password: e.target.value })
              }
            />
          </Field>
          <button disabled={busy}>Sign in</button>
        </form>
      </section>
    </main>
  );
}

export function AccountView({ user, run }) {
  return (
    <section className="panel">
      <h2>Change password</h2>
      <p>
        {user.name} · {user.email}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.target;
          run(async () => {
            await api("password", Object.fromEntries(new FormData(form)));
            form.reset();
          }, "Password changed in Firebase.");
        }}
      >
        <Field label="Current password">
          <input
            type="password"
            name="current"
            autoComplete="current-password"
            required
          />
        </Field>
        <Field label="New password (10–128 characters)">
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={128}
            required
          />
        </Field>
        <button>Change password</button>
      </form>
    </section>
  );
}
