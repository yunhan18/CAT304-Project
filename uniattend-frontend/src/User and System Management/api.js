import {
  auth,
  authReady,
  loginFirebase,
  logoutFirebase,
  changeFirebasePassword,
} from "./firebase";
const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
export async function apiFetch(path, options = {}) {
  await authReady;
  const user = auth.currentUser;
  if (!user) {
    const e = new Error("Please sign in");
    e.status = 401;
    throw e;
  }
  const token = await user.getIdToken();
  return fetch(base + "/api/" + path, {
    ...options,
    headers: { ...options.headers, Authorization: "Bearer " + token },
  });
}
export async function api(path, data) {
  if (path === "login") {
    await loginFirebase(data);
    return { ok: true };
  }
  if (path === "logout") {
    await logoutFirebase();
    return { ok: true };
  }
  if (path === "password") {
    await changeFirebasePassword(data);
    return { ok: true };
  }
  const r = await apiFetch(path, {
    method: data === undefined ? "GET" : "POST",
    headers:
      data === undefined
        ? {}
        : { "Content-Type": "application/json", "X-UniAttend": "1" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  let result;
  try {
    result = await r.json();
  } catch {
    throw new Error(
      "Cannot reach the UniAttend API. Start the backend or check the Hosting API rewrite.",
    );
  }
  if (!r.ok) {
    const e = new Error(result.error || "Request failed");
    e.status = r.status;
    throw e;
  }
  return result;
}
