import * as push from "web-push";
import { Queue } from "@vercel/queue";
import { z } from "zod";
import { digest } from "./auth.js";
import type { Database } from "./database.js";
import { announcement, type EventAlert, type Notice } from "../src/notices.js";
import type { CalendarEvent } from "../src/types.js";

const device = z.object({
  endpoint: z
    .string()
    .max(2048)
    .refine((value) => {
      try {
        const u = new URL(value);
        return (
          u.protocol === "https:" &&
          !u.port &&
          !u.username &&
          !u.password &&
          !u.hash &&
          u.pathname.length > 1 &&
          ([
            "fcm.googleapis.com",
            "updates.push.services.mozilla.com",
            "web.push.apple.com",
            "push.apple.com",
          ].includes(u.hostname) ||
            u.hostname.endsWith(".notify.windows.com"))
        );
      } catch {
        return false;
      }
    }),
  keys: z.object({
    p256dh: z.string().regex(/^B[A-Za-z0-9_-]{86}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  }),
});
async function keys(db: Database) {
  let row = (await db.query("SELECT keys FROM push_keys WHERE id=1")).rows[0];
  if (!row) {
    await db.query(
      "INSERT INTO push_keys VALUES(1,$1::jsonb) ON CONFLICT DO NOTHING",
      [JSON.stringify(push.generateVAPIDKeys())],
    );
    row = (await db.query("SELECT keys FROM push_keys WHERE id=1")).rows[0];
  }
  return row.keys as { publicKey: string; privateKey: string };
}
async function deliver(
  db: Database,
  sub: push.PushSubscription,
  payload: object,
  origin: string,
  ttl: number,
  urgent = false,
) {
  return push.sendNotification(sub, JSON.stringify(payload), {
    vapidDetails: {
      subject: origin.startsWith("https:")
        ? origin
        : "https://2627-paris-calendar.vercel.app",
      ...(await keys(db)),
    },
    TTL: ttl,
    urgency: urgent ? "high" : "normal",
    timeout: 6000,
  });
}
export const queue = new Queue({ routing: "pin" });
const topic = "calendar-alerts";
// One silent round trip per deployment. No announcement or device payload is involved.
async function checkQueue(db: Database) {
  const id = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL;
  if (!id || process.env.VERCEL !== "1") return "local";
  const check = await db.query(
    `INSERT INTO queue_checks(id) VALUES($1) ON CONFLICT(id) DO UPDATE SET started=now()
 WHERE queue_checks.completed IS NULL AND queue_checks.started < now()-interval '10 minutes' RETURNING id`,
    [id],
  );
  if (check.rows.length) {
    try {
      await queue.send(topic, { probe: id }, { delaySeconds: 4 });
    } catch (error) {
      const status = (error as { status?: number }).status;
      const code = Number.isInteger(status) ? String(status) : "error";
      await db.query(
        "INSERT INTO queue_checks(id) VALUES($1) ON CONFLICT DO NOTHING",
        [id + ":failed:" + code],
      );
      console.error("Notification scheduler check failed", code);
      return "failed-" + code;
    }
    return "pending";
  }
  const result = await db.query(
    "SELECT completed, (SELECT split_part(id,':failed:',2) FROM queue_checks WHERE starts_with(id,$1||':failed:') LIMIT 1) AS failure FROM queue_checks WHERE id=$1",
    [id],
  );
  return result.rows[0]?.completed
    ? "ready"
    : result.rows[0]?.failure
      ? "failed-" + result.rows[0].failure
      : "pending";
}
export async function wake(due: number) {
  if (process.env.VERCEL !== "1") return;
  const delaySeconds = Math.max(
    3,
    Math.min(5 * 86400, Math.ceil((due - Date.now()) / 1000)),
  );
  await queue.send(topic, { due }, { delaySeconds, retentionSeconds: 604800 });
}

// Publishing and snapshotting the recipients share one statement, even with simultaneous workers.
export async function dispatch(db: Database, origin: string) {
  await db.query(`WITH fresh AS (
 UPDATE notices SET published=now() WHERE published IS NULL AND due<=now() RETURNING id,content,due)
 INSERT INTO deliveries(notice,device)
 SELECT f.id,d.id FROM fresh f CROSS JOIN push_devices d
 WHERE f.due + CASE WHEN f.content->>'kind'='Reminder' THEN (f.content->>'minutes')::int*interval '1 minute' ELSE interval '6 hours' END > now()
 ON CONFLICT DO NOTHING`);
  const jobs = (
    await db.query(`WITH batch AS (
 SELECT notice,device FROM deliveries WHERE status='pending' AND available<=now()
 LIMIT 40 FOR UPDATE SKIP LOCKED), claimed AS (
 UPDATE deliveries d SET available=now()+interval '2 minutes', attempts=attempts+1 FROM batch b
 WHERE d.notice=b.notice AND d.device=b.device RETURNING d.*)
 SELECT c.*, p.subscription,n.content,n.due FROM claimed c JOIN notices n ON c.notice=n.id LEFT JOIN push_devices p ON c.device=p.id`)
  ).rows;
  if (!jobs.length) return;
  await Promise.all(
    jobs.map(async (job) => {
      const n = job.content;
      const ttl =
        Math.floor((Date.parse(job.due) - Date.now()) / 1000) +
        (n.minutes ? 60 * n.minutes : 21600);
      let status = "failed";
      if (job.subscription && ttl > 0)
        try {
          await deliver(
            db,
            job.subscription,
            {
              id: job.notice,
              title: n.title,
              message: n.message,
              priority: n.priority,
              eventId: n.eventId,
            },
            origin,
            ttl,
            n.priority === "Urgent",
          );
          status = "accepted";
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 410 || code === 404)
            await db.query("DELETE FROM push_devices WHERE id=$1", [
              job.device,
            ]);
          else if (job.attempts < 3 && (!code || code === 429 || code >= 500))
            status = "pending";
        }
      await db.query(
        "UPDATE deliveries SET status=$3,available=now()+interval '1 minute' WHERE notice=$1 AND device=$2",
        [job.notice, job.device, status],
      );
    }),
  );
}
export async function worker(db: Database, origin: string, due: number) {
  if (due > Date.now()) {
    await wake(due);
    return;
  }
  await dispatch(db, origin);
  const pending = (
    await db.query(
      "SELECT min(available) AS at FROM deliveries WHERE status='pending'",
    )
  ).rows[0].at;
  if (pending) await wake(new Date(pending).getTime());
}
type Reply = (status: number, data: unknown) => Response;
export async function notificationApi(
  db: Database,
  action: string,
  method: string,
  body: () => Promise<unknown>,
  admin: boolean,
  csrf: boolean,
  origin: string,
  reply: Reply,
) {
  if (action === "notices" && method === "GET") {
    if (process.env.VERCEL !== "1") await dispatch(db, origin);
    const rows = (
      await db.query(
        `SELECT n.content,n.id,n.due,n.published,
 count(*) FILTER (WHERE status='accepted')::int AS accepted,count(*) FILTER (WHERE status='failed')::int AS failed,count(*) FILTER (WHERE status='pending')::int AS pending
 FROM notices n LEFT JOIN deliveries d ON d.notice=n.id
 WHERE n.published IS NOT NULL OR $1 GROUP BY n.id ORDER BY n.published DESC NULLS FIRST,n.due`,
        [admin],
      )
    ).rows.map(({ content, id, due, published, ...stats }) => ({
      ...content,
      id,
      due,
      published,
      ...(admin ? stats : {}),
    }));
    const scheduler = await checkQueue(db);
    return reply(200, {
      queueReady: scheduler === "ready",
      scheduler,
      publicKey: (await keys(db)).publicKey,
      notices: rows.filter((n) => n.published).slice(0, admin ? 500 : 100),
      ...(admin
        ? {
            scheduled: rows.filter((n) => !n.published),
            devices: (
              await db.query("SELECT count(*)::int AS total FROM push_devices")
            ).rows[0].total,
          }
        : {}),
    });
  }
  if (method !== "POST") return reply(405, { error: "Expected POST." });
  if (
    action === "subscribe" ||
    action === "unsubscribe" ||
    action === "test-push"
  ) {
    if (action === "test-push" && !csrf)
      return reply(admin ? 403 : 401, { error: "Sign in as an admin again." });
    const parsed = device.safeParse(await body());
    if (!parsed.success)
      return reply(400, {
        error: "This push service or device is unsupported.",
      });
    const sub = parsed.data,
      id = digest(JSON.stringify(sub));
    if (action === "subscribe")
      await db.query(
        "INSERT INTO push_devices VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING",
        [id, JSON.stringify(sub)],
      );
    else if (action === "unsubscribe")
      await db.query("DELETE FROM push_devices WHERE id=$1", [id]);
    else {
      if (
        !(await db.query("SELECT 1 FROM push_devices WHERE id=$1", [id])).rows
          .length
      )
        return reply(400, {
          error: "Enable notifications on this device first.",
        });
      try {
        await deliver(
          db,
          sub,
          {
            title: "GG Calendar test",
            message: "Notifications are enabled on this device.",
            id: "test",
          },
          origin,
          60,
        );
      } catch {
        return reply(502, {
          error: "Test failed. Check notification permissions and try again.",
        });
      }
    }
    return reply(200, { ok: true });
  }
  if (!csrf)
    return reply(admin ? 403 : 401, { error: "Sign in as an admin again." });
  if (action === "cancel-notice") {
    const result = z
      .object({ id: z.string().max(100) })
      .safeParse(await body());
    if (!result.success)
      return reply(400, { error: "Choose a scheduled notification." });
    const deleted = await db.query(
      "DELETE FROM notices WHERE id=$1 AND published IS NULL RETURNING id",
      [result.data.id],
    );
    return deleted.rows.length
      ? reply(200, { ok: true })
      : reply(409, { error: "This notification is no longer scheduled." });
  }
  const parsed = announcement.safeParse(await body());
  if (!parsed.success)
    return reply(400, {
      error: "Check your title, message and scheduled time.",
    });
  const { id, due, ...content } = parsed.data;
  if (due && Date.parse(due) <= Date.now())
    return reply(400, { error: "Choose a future time in Paris." });
  if (
    content.eventId &&
    !(
      await db.query(
        "SELECT 1 FROM calendar_state WHERE data->'events' @> $1::jsonb",
        [JSON.stringify([{ id: content.eventId }])],
      )
    ).rows.length
  )
    return reply(400, { error: "This event is no longer available." });
  await wake(due ? Date.parse(due) : Date.now());
  await db.query(
    "INSERT INTO notices(id,due,content) VALUES($1,coalesce($2::timestamptz,now()),$3::jsonb) ON CONFLICT DO NOTHING",
    [id, due ?? null, JSON.stringify(content)],
  );
  if (!due) await dispatch(db, origin);
  return reply(200, { ok: true });
}

export function eventJobs(e: CalendarEvent, alert: EventAlert) {
  const jobs: Pick<
    Notice,
    | "id"
    | "due"
    | "title"
    | "message"
    | "priority"
    | "eventId"
    | "minutes"
    | "kind"
  >[] = [];
  const { updatedAt, ...fields } = e;
  if (alert.message)
    jobs.push({
      id: digest(JSON.stringify([fields, alert.message])),
      due: new Date().toISOString(),
      kind: "Event update",
      title: e.status === "Canceled" ? "Event canceled" : "Schedule update",
      message: alert.message,
      priority: "Important",
      eventId: e.id,
    });
  if (alert.minutes && e.status !== "Canceled" && !e.allDay) {
    const due = new Date(
      Date.parse(e.startAt) - alert.minutes * 60000,
    ).toISOString();
    jobs.push({
      id: crypto.randomUUID(),
      due,
      minutes: alert.minutes,
      kind: "Reminder",
      title: "Event reminder",
      message: alert.reminder || e.title.slice(0, 360),
      priority: "General",
      eventId: e.id,
    });
  }
  return jobs;
}
