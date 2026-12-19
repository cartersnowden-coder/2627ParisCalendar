import { notificationApi, eventJobs, wake, dispatch } from "./notifications.js";
import { eventAlert } from "../src/notices.js";
import { z } from "zod";
import { calendarSchema, eventSchema } from "../src/shared.js";
import { constantEqual, digest, token, verifyPassword } from "./auth.js";
import { initialize, productionDatabase, type Database } from "./database.js";
export interface Config {
  origin: string;
  username: string;
  passwordHash: string;
  production: boolean;
}
export function configuration(): Config {
  return {
    origin: (process.env.APP_ORIGIN || "").trim(),
    username: (process.env.ADMIN_USERNAME || "").trim(),
    passwordHash: (process.env.ADMIN_PASSWORD_HASH || "").trim(),
    production: process.env.NODE_ENV === "production",
  };
}
export function createHandler(database: () => Database, config: () => Config) {
  let ready: Promise<void> | undefined;
  return async function handle(request: Request): Promise<Response> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    };
    const reply = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers });
    try {
      const c = config();
      const setupIssues: string[] = [];
      if (!c.origin) setupIssues.push("APP_ORIGIN is missing");
      if (!c.username) setupIssues.push("ADMIN_USERNAME is missing");
      if (!c.passwordHash) setupIssues.push("ADMIN_PASSWORD_HASH is missing");
      else if (!/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(c.passwordHash)) {
        const parts = c.passwordHash.split(":");
        const checks = [
          `${c.passwordHash.length} characters received; expected 168`,
          `scrypt prefix ${parts[0] === "scrypt" ? "present" : "missing"}`,
          `salt format ${/^[a-f0-9]{32}$/.test(parts[1] || "") ? "valid" : "invalid"}`,
          `hash format ${/^[a-f0-9]{128}$/.test(parts[2] || "") ? "valid" : "invalid"}`,
          `${parts.length} colon-separated parts; expected 3`,
        ];
        setupIssues.push(
          `ADMIN_PASSWORD_HASH is malformed (${checks.join("; ")}); use the complete generated scrypt: line`,
        );
      }
      if (setupIssues.length)
        return reply(503, {
          error: `Calendar setup is incomplete: ${setupIssues.join("; ")}. Update the Production environment settings and redeploy.`,
        });
      if (c.production && new URL(c.origin).protocol !== "https:")
        return reply(503, {
          error: "APP_ORIGIN must use HTTPS in production.",
        });
      const url = new URL(request.url);
      const action = url.searchParams.get("action") || "state";
      if (!["GET", "POST", "PUT"].includes(request.method))
        return reply(405, { error: "Method not allowed" });
      if (
        request.method !== "GET" &&
        request.headers.get("origin") !== new URL(c.origin).origin
      )
        return reply(403, {
          error: "This request did not originate from the calendar.",
        });
      if (
        request.method !== "GET" &&
        !request.headers.get("content-type")?.startsWith("application/json")
      )
        return reply(415, { error: "Expected JSON" });
      const db = database();
      ready ??= initialize(db).catch((error) => {
        ready = undefined;
        throw error;
      });
      await ready;
      const cookieName = c.production
        ? "__Host-calendar_session"
        : "calendar_session";
      const cookie =
        request.headers
          .get("cookie")
          ?.split(";")
          .map((s) => s.trim())
          .find((s) => s.startsWith(cookieName + "="))
          ?.slice(cookieName.length + 1) || "";
      const fingerprint = digest(c.username + ":" + c.passwordHash);
      const session = cookie
        ? (
            await db.query(
              "SELECT * FROM calendar_sessions WHERE token_hash=$1 AND expires_at>now() AND credential_fingerprint=$2",
              [digest(cookie), fingerprint],
            )
          ).rows[0]
        : undefined;
      const body = async () => {
        const raw = await request.text();
        if (Buffer.byteLength(raw) > 2000000)
          throw new Error("PAYLOAD_TOO_LARGE");
        try {
          return JSON.parse(raw);
        } catch {
          throw new Error("INVALID_JSON");
        }
      };
      if (action === "login" && request.method === "POST") {
        const input = z
          .object({
            username: z.string().max(100),
            password: z.string().max(256),
          })
          .safeParse(await body());
        if (!input.success)
          return reply(400, { error: "Enter a valid username and password." });
        // Limits are shared by all server instances. Usernames are deliberately not used as buckets.
        const limit = await db.query(
          `INSERT INTO calendar_login_limits(bucket,attempts,reset_at) VALUES('admin',1,now()+interval '15 minutes') ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN calendar_login_limits.reset_at<=now() THEN 1 ELSE calendar_login_limits.attempts+1 END,reset_at=CASE WHEN calendar_login_limits.reset_at<=now() THEN now()+interval '15 minutes' ELSE calendar_login_limits.reset_at END RETURNING attempts`,
        );
        if (limit.rows[0].attempts > 20) {
          headers["Retry-After"] = "900";
          return reply(429, {
            error: "Too many sign-in attempts. Try again in 15 minutes.",
          });
        }
        const valid = await verifyPassword(input.data.password, c.passwordHash);
        if (!valid || !constantEqual(input.data.username, c.username))
          return reply(401, {
            error: "The username or password is incorrect.",
          });
        await db.query(
          "DELETE FROM calendar_login_limits WHERE bucket='admin'",
        );
        const key = token(),
          csrf = token();
        await db.query(
          "INSERT INTO calendar_sessions(token_hash,csrf,credential_fingerprint,expires_at) VALUES($1,$2,$3,now()+interval '8 hours')",
          [digest(key), csrf, fingerprint],
        );
        await db.query("DELETE FROM calendar_sessions WHERE expires_at<=now()");
        await db.query(
          "INSERT INTO calendar_audit(action) VALUES('admin_sign_in')",
        );
        headers["Set-Cookie"] =
          `${cookieName}=${key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800${c.production ? "; Secure" : ""}`;
        return reply(200, { role: "Admin", csrfToken: csrf });
      }
      if (action === "logout" && request.method === "POST") {
        if (
          session &&
          !constantEqual(
            request.headers.get("x-csrf-token") || "",
            session.csrf,
          )
        )
          return reply(403, {
            error: "Reload the calendar before trying again.",
          });
        if (cookie)
          await db.query("DELETE FROM calendar_sessions WHERE token_hash=$1", [
            digest(cookie),
          ]);
        headers["Set-Cookie"] =
          `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${c.production ? "; Secure" : ""}`;
        return reply(200, { role: "Viewer" });
      }
      if (
        [
          "notices",
          "announce",
          "cancel-notice",
          "subscribe",
          "unsubscribe",
          "test-push",
        ].includes(action)
      ) {
        return await notificationApi(
          db,
          action,
          request.method,
          body,
          !!session,
          !!session &&
            constantEqual(
              request.headers.get("x-csrf-token") || "",
              session.csrf,
            ),
          c.origin,
          reply,
        );
      }
      if (action !== "state") return reply(404, { error: "Unknown action" });
      if (request.method === "GET") {
        const row = (await db.query("SELECT * FROM calendar_state WHERE id=1"))
          .rows[0];
        return reply(200, {
          revision: row.revision,
          data: row.data,
          updatedAt: row.updated_at,
          role: session ? "Admin" : "Viewer",
          ...(session ? { csrfToken: session.csrf } : {}),
        });
      }
      if (request.method !== "PUT")
        return reply(405, { error: "Method not allowed" });
      if (!session)
        return reply(401, {
          error: "Admin sign-in is required to make changes.",
        });
      if (
        !constantEqual(request.headers.get("x-csrf-token") || "", session.csrf)
      )
        return reply(403, {
          error: "Reload the calendar before trying again.",
        });
      const input = z
        .object({
          revision: z.number().int().nonnegative(),
          data: calendarSchema,
          alert: eventAlert.optional(),
        })
        .safeParse(await body());
      if (!input.success)
        return reply(400, {
          error: input.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        });
      const current = (
        await db.query("SELECT data FROM calendar_state WHERE id=1")
      ).rows[0].data;
      const stamp = new Date().toISOString();
      for (const e of input.data.data.events) {
        const before = current.events.find(
          (v: { id: string }) => v.id === e.id,
        );
        if (
          JSON.stringify(e) !==
          JSON.stringify(before ? eventSchema.parse(before) : undefined)
        )
          e.updatedAt = stamp;
      }
      const alert = input.data.alert;
      const edited = input.data.data.events.find(
        (e) => e.id === alert?.eventId,
      );
      if (alert && !edited)
        return reply(400, { error: "Choose a valid event." });
      const jobs = alert && edited ? eventJobs(edited, alert) : [];
      if (jobs.some((j) => j.minutes && Date.parse(j.due) <= Date.now()))
        return reply(400, {
          error:
            "That reminder time has passed. Choose a shorter lead time or turn the reminder off.",
        });
      for (const job of jobs) await wake(Date.parse(job.due));
      const result = await db.query(
        `WITH saved AS(UPDATE calendar_state SET data=$1::jsonb,revision=revision+1,updated_at=now() WHERE id=1 AND revision=$2 RETURNING *),
        audited AS(INSERT INTO calendar_audit(action,revision) SELECT 'calendar_saved',revision FROM saved),
        removed AS(DELETE FROM notices n USING saved s WHERE n.published IS NULL AND n.content->>'kind'='Reminder' AND
        (n.content->>'eventId'=$3 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.data->'events') e WHERE e->>'id'=n.content->>'eventId' AND e->>'status'<>'Canceled' AND e->>'allDay'='false' AND (e->>'startAt')::timestamptz=n.due+(n.content->>'minutes')::int*interval '1 minute'))),
        queued AS(INSERT INTO notices(id,due,content) SELECT j->>'id',(j->>'due')::timestamptz,j-'due'-'id' FROM saved CROSS JOIN jsonb_array_elements($4::jsonb) j ON CONFLICT DO NOTHING)
        SELECT * FROM saved`,
        [
          JSON.stringify(input.data.data),
          input.data.revision,
          alert?.minutes ? alert.eventId : null,
          JSON.stringify(jobs),
        ],
      );
      if (!result.rows.length)
        return reply(409, {
          error:
            "Someone else updated the calendar. Your changes were not saved. Reload the latest version, then reapply your changes.",
        });
      if (jobs.some((j) => !j.minutes))
        await dispatch(db, c.origin).catch(() =>
          console.error("Alert queued for retry"),
        );
      const row = result.rows[0];
      return reply(200, {
        revision: row.revision,
        data: row.data,
        updatedAt: row.updated_at,
        role: "Admin",
        csrfToken: session.csrf,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "INVALID_JSON")
        return reply(400, { error: "Invalid JSON" });
      if (message === "PAYLOAD_TOO_LARGE")
        return reply(413, {
          error: "The calendar is too large to save in one request.",
        });
      console.error(
        "Calendar request failed:",
        error instanceof Error ? error.name : "Unknown error",
      );
      return reply(503, {
        error:
          "The calendar service is unavailable. Your changes were not saved. Please try again.",
      });
    }
  };
}
export const handleRequest = createHandler(productionDatabase, configuration);
