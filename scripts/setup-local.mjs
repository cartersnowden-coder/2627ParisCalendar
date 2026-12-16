import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { mkdir, access, writeFile } from "node:fs/promises";
try {
  await access(".env.local");
  console.log(".env.local already exists; left unchanged.");
  process.exit(0);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
await mkdir(".local", { recursive: true, mode: 0o700 });
const password = randomBytes(24).toString("base64url");
const salt = randomBytes(16).toString("hex");
const hash = await promisify(scrypt)(password, salt, 64, {
  N: 32768,
  r: 8,
  p: 3,
  maxmem: 64 * 1024 * 1024,
});
const encoded = `scrypt:${salt}:${hash.toString("hex")}`;
await writeFile(
  ".local/admin-access.txt",
  `Local calendar admin access\nURL: http://127.0.0.1:5174\nUsername: calendar-admin\nPassword: ${password}\n\nLocal password hash: ${encoded}\nThese are local-only credentials. Vercel needs its own configuration.\n`,
  { flag: "wx", mode: 0o600 },
);
await writeFile(
  ".env.local",
  `APP_ORIGIN=http://127.0.0.1:5174\nADMIN_USERNAME=calendar-admin\nADMIN_PASSWORD_HASH=${encoded}\n`,
  { flag: "wx", mode: 0o600 },
);
console.log(
  "Local setup created. Credentials are in .local/admin-access.txt (not tracked by Git).",
);
