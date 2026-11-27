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
  const request = {
    ...options,
    headers: { ...options.headers, Authorization: "Bearer " + token },
  };
  const isDashboardRead = path === "state" && (!options.method || options.method === "GET");
  const delays = isDashboardRead ? [0, 250, 500, 1000] : [0];
  for (const [index, delay] of delays.entries()) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const lastAttempt = index === delays.length - 1;
    try {
      const response = await fetch(base + "/api/" + path, request);
      if (lastAttempt || ![500, 502, 503, 504].includes(response.status)) return response;
      await response.body?.cancel();
    } catch (error) {
      if (lastAttempt || error.name === "AbortError") throw error;
    }
  }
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
