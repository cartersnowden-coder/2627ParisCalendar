import { scrypt, randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { promisify } from "node:util";
// Accept the password on stdin; it never becomes a shell argument or repository file.
let value = "";
if (process.stdin.isTTY) {
  process.stdout.write("New admin password (hidden, 14+ characters): ");
  const muted = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output: muted,
    terminal: true,
  });
  value = await rl.question("");
  rl.close();
  process.stdout.write("\n");
} else {
  for await (const chunk of process.stdin) value += chunk;
}
const password = value.replace(/\r?\n$/, "");
if (password.length < 14 || password.length > 256)
  throw new Error("Use a password of 14–256 characters.");
const salt = randomBytes(16).toString("hex");
const hash = await promisify(scrypt)(password, salt, 64, {
  N: 32768,
  r: 8,
  p: 3,
  maxmem: 64 * 1024 * 1024,
});
process.stdout.write(`scrypt:${salt}:${hash.toString("hex")}\n`);
