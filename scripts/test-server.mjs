import { spawn } from "node:child_process";
import { scrypt, randomBytes } from "node:crypto";
import { promisify } from "node:util";
const salt = randomBytes(16).toString("hex");
const hash = await promisify(scrypt)("browser-test-only-password", salt, 64, {
  N: 32768,
  r: 8,
  p: 3,
  maxmem: 64 * 1024 * 1024,
});
const child = spawn(process.execPath, ["scripts/dev.mjs"], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_URL: "",
    APP_ORIGIN: "http://127.0.0.1:5185",
    CALENDAR_PORT: "5185",
    API_PORT: "3002",
    ADMIN_USERNAME: "browser-test-admin",
    ADMIN_PASSWORD_HASH: `scrypt:${salt}:${hash.toString("hex")}`,
    LOCAL_DATABASE_PATH: ":memory:",
  },
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => {
  process.exitCode = code || 0;
});
