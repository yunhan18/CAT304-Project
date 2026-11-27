import { spawn } from "node:child_process";

const options = process.argv.slice(2);
const url = `http://localhost:${process.env.VITE_DEV_PORT || 5175}/`;

async function isUniAttendRunning() {
  try {
    const response = await fetch(url + "api/health", { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return false;
    const health = await response.json();
    return health.ok === true && health.service === "UniAttend Firebase API";
  } catch {
    return false;
  }
}

if (options.length === 0 && await isUniAttendRunning()) {
  console.log("UniAttend is already running.");
  console.log(`  Local: ${url}`);
} else {
  const args = [process.env.npm_execpath, "--silent", "run", "dev:app", ...options];
  const child = spawn(process.execPath, args, { stdio: "inherit" });
  child.on("error", (error) => {
    console.error("Could not start UniAttend:", error.message);
    process.exitCode = 1;
  });
  child.on("exit", (code, signal) => {
    process.exitCode = code ?? (signal === "SIGINT" ? 130 : 1);
  });
}
