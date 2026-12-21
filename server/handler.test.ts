// @vitest-environment node
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
  expect,
  vi,
} from "vitest";
vi.mock("web-push", async (importOriginal) => ({
  ...(await importOriginal<typeof import("web-push")>()),
  sendNotification: vi.fn(),
}));
import { PGlite } from "@electric-sql/pglite";
import { createHandler, configuration, type Config } from "./handler.js";
import { hashPassword } from "./auth.js";
import { leadershipStream } from "../src/defaults.js";
import { initialize } from "./database.js";
let db: PGlite, config: Config, handle: ReturnType<typeof createHandler>;
const origin = "http://127.0.0.1:5174";
const password = "integration-test-only-password";
beforeAll(async () => {
  db = new PGlite();
  await initialize(db);
  config = {
    origin,
    username: "test-admin",
    passwordHash: await hashPassword(password),
    production: false,
  };
}, 30000);
beforeEach(async () => {
  await db.query(
    "TRUNCATE calendar_migrations,calendar_state,calendar_sessions,calendar_login_limits,calendar_audit",
  );
  handle = createHandler(
    () => db,
    () => config,
  );
});
afterAll(async () => db.close());
function call(
  action = "state",
  method = "GET",
  body?: unknown,
  cookie = "",
  csrf = "",
  from = origin,
) {
  return handle(
    new Request(`${origin}/api/calendar?action=${action}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Origin: from,
        Cookie: cookie,
        "X-CSRF-Token": csrf,
      },
      ...(body === undefined
        ? {}
        : { body: typeof body === "string" ? body : JSON.stringify(body) }),
    }),
  );
}
async function admin() {
  const response = await call("login", "POST", {
    username: config.username,
    password,
  });
  expect(response.status).toBe(200);
  return {
    cookie: response.headers.get("set-cookie")!.split(";")[0],
    csrf: (await response.json()).csrfToken,
  };
}
async function state(cookie = "") {
  return (await call("state", "GET", undefined, cookie)).json();
}
const event = {
  id: "verified-event",
  title: "Approved planning meeting",
  startAt: "2027-01-20T09:00:00Z",
  endAt: "2027-01-20T10:00:00Z",
  timeZone: "Europe/Paris",
  city: "Paris",
  allDay: false,
  streamIds: ["staff"],
  location: "Approved room",
  meetingPoint: "Reception",
  owner: "Operations",
  audience: "Staff",
  status: "Confirmed",
};
describe("shared calendar API", () => {
  it("saves and reloads an event while optional logistics are blank", async () => {
    const auth = await admin();
    const current = await state(auth.cookie);
    const draft = {
      ...event,
      location: "",
      meetingPoint: "",
      owner: "",
      audience: "",
    };
    const response = await call(
      "state",
      "PUT",
      {
        revision: current.revision,
        data: { ...current.data, events: [draft] },
      },
      auth.cookie,
      auth.csrf,
    );
    expect(response.status).toBe(200);
    expect((await state()).data.events[0]).toMatchObject(draft);
  });
  it("adds Leadership/Ownership once without changing existing calendar data or undoing admin deletions", async () => {
    const original = {
      events: [{ id: "existing", streamIds: ["custom"] }],
      streams: [{ id: "custom", name: "Custom" }],
      emergencySections: [],
    };
    await db.query("INSERT INTO calendar_state(id,data) VALUES(1,$1::jsonb)", [
      JSON.stringify(original),
    ]);
    await initialize(db);
    await initialize(db);
    expect(
      (await db.query("SELECT revision,data FROM calendar_state")).rows,
    ).toEqual([
      {
        revision: 1,
        data: { ...original, streams: [...original.streams, leadershipStream] },
      },
    ]);
    await db.query("UPDATE calendar_state SET data=$1::jsonb", [
      JSON.stringify(original),
    ]);
    await initialize(db);
    expect((await db.query("SELECT data FROM calendar_state")).rows[0]).toEqual(
      { data: original },
    );
  });
  it("starts empty with no sample events, real dates, or confirmed emergency claims", async () => {
    const data = await state();
    expect(data.role).toBe("Viewer");
    expect(data.data.events).toEqual([]);
    expect(
      data.data.emergencySections.every(
        (s: { status: string }) => s.status !== "Confirmed",
      ),
    ).toBe(true);
    expect(data).not.toHaveProperty("csrfToken");
  });
  it("rejects anonymous and forged-role writes", async () => {
    const current = await state();
    expect(
      (await call("state", "PUT", { ...current, role: "Admin" })).status,
    ).toBe(401);
  });
  it("requires valid credentials and uses HttpOnly sessions", async () => {
    expect(
      (
        await call("login", "POST", {
          username: "test-admin",
          password: "wrong",
        })
      ).status,
    ).toBe(401);
    const auth = await admin();
    expect(auth.cookie).toMatch(/^calendar_session=/);
    expect((await state(auth.cookie)).role).toBe("Admin");
    const stored = await db.query<{ token_hash: string }>(
      "SELECT token_hash FROM calendar_sessions",
    );
    expect(auth.cookie.includes(stored.rows[0].token_hash as string)).toBe(
      false,
    );
  });
  it("rejects cross-origin logins and cross-origin writes", async () => {
    expect(
      (
        await call(
          "login",
          "POST",
          { username: "test-admin", password },
          "",
          "",
          "https://attacker.invalid",
        )
      ).status,
    ).toBe(403);
    const a = await admin();
    const current = await state();
    expect(
      (
        await call(
          "state",
          "PUT",
          current,
          a.cookie,
          a.csrf,
          "https://attacker.invalid",
        )
      ).status,
    ).toBe(403);
  });
  it("requires CSRF token for authenticated writes and logout", async () => {
    const a = await admin();
    expect((await call("state", "PUT", await state(), a.cookie)).status).toBe(
      403,
    );
    expect((await call("logout", "POST", {}, a.cookie)).status).toBe(403);
  });
  it("shares persisted events between browsers and handler instances", async () => {
    const a = await admin();
    const current = await state();
    const gamePresentationNotes =
      "Game Presentation pickup at separate hotel.\nStaff call: 8:15 AM.";
    current.data.events = [
      {
        ...event,
        transportationNotes: "Main staff coaches depart at 8 AM.",
        gamePresentationNotes,
      },
    ];
    const saved = await call("state", "PUT", current, a.cookie, a.csrf);
    expect(saved.status).toBe(200);
    handle = createHandler(
      () => db,
      () => config,
    );
    const viewer = await state();
    expect(viewer.data.events[0].title).toBe(event.title);
    expect(viewer.data.events[0].transportationNotes).toBe(
      "Main staff coaches depart at 8 AM.",
    );
    expect(viewer.data.events[0].gamePresentationNotes).toBe(
      gamePresentationNotes,
    );
    expect(viewer.data.events[0].updatedAt).toBeTruthy();
    expect(viewer.revision).toBe(1);
    expect(viewer.role).toBe("Viewer");
    const audit = await db.query(
      "SELECT * FROM calendar_audit WHERE action='calendar_saved'",
    );
    expect(audit.rows).toHaveLength(1);
  });
  it("rejects stale writes without overwriting a newer event", async () => {
    const a = await admin();
    const current = await state();
    current.data.events = [{ ...event }];
    expect((await call("state", "PUT", current, a.cookie, a.csrf)).status).toBe(
      200,
    );
    current.data.events[0].title = "Stale change";
    expect((await call("state", "PUT", current, a.cookie, a.csrf)).status).toBe(
      409,
    );
    expect((await state()).data.events[0].title).toBe(event.title);
  });
  it("validates time ordering, required fields and stream references on the server", async () => {
    const a = await admin();
    const current = await state();
    for (const invalid of [
      { ...event, endAt: event.startAt },
      { ...event, title: "" },
      { ...event, streamIds: [] },
      { ...event, streamIds: ["nonexistent"] },
      { ...event, timeZone: "not-a-zone" },
    ]) {
      current.data.events = [invalid];
      expect(
        (await call("state", "PUT", current, a.cookie, a.csrf)).status,
      ).toBe(400);
    }
    expect((await state()).data.events).toEqual([]);
  });
  it("does not allow sample emergency data to be confirmed or an untrusted URL", async () => {
    const a = await admin();
    const current = await state();
    current.data.emergencySections[0] = {
      ...current.data.emergencySections[0],
      status: "Confirmed",
      sampleOnly: true,
    };
    expect((await call("state", "PUT", current, a.cookie, a.csrf)).status).toBe(
      400,
    );
    current.data.emergencySections[0] = {
      ...current.data.emergencySections[0],
      status: "Draft",
      url: "javascript:alert(1)",
    };
    expect((await call("state", "PUT", current, a.cookie, a.csrf)).status).toBe(
      400,
    );
  });
  it("revokes sessions on logout, expiry and credential rotation", async () => {
    let a = await admin();
    expect((await call("logout", "POST", {}, a.cookie, a.csrf)).status).toBe(
      200,
    );
    expect((await state(a.cookie)).role).toBe("Viewer");
    a = await admin();
    await db.query(
      "UPDATE calendar_sessions SET expires_at=now()-interval '1 second'",
    );
    expect((await state(a.cookie)).role).toBe("Viewer");
    a = await admin();
    const previous = config;
    config = { ...config, username: "rotated-admin" };
    expect((await state(a.cookie)).role).toBe("Viewer");
    config = previous;
  });
  it("throttles repeated failed sign-ins across server instances", async () => {
    await state();
    await db.query(
      "INSERT INTO calendar_login_limits VALUES('admin',20,now()+interval '15 minutes')",
    );
    handle = createHandler(
      () => db,
      () => config,
    );
    expect(
      (
        await call("login", "POST", {
          username: config.username,
          password: "wrong",
        })
      ).status,
    ).toBe(429);
  });
  it("fails closed when credentials or HTTPS configuration are missing", async () => {
    const before = config;
    config = { ...config, passwordHash: "" };
    expect((await call()).status).toBe(503);
    config = { ...before, production: true };
    expect((await call()).status).toBe(503);
    config = before;
  });
  it("reports malformed JSON without returning success", async () => {
    expect((await call("login", "POST", "{broken")).status).toBe(400);
  });
});

describe("configuration diagnostics", () => {
  it("trims copied whitespace from deployment settings", () => {
    vi.stubEnv("APP_ORIGIN", " https://calendar.example ");
    vi.stubEnv("ADMIN_USERNAME", " admin ");
    vi.stubEnv("ADMIN_PASSWORD_HASH", " scrypt:fixture\n");
    try {
      expect(configuration()).toMatchObject({
        origin: "https://calendar.example",
        username: "admin",
        passwordHash: "scrypt:fixture",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("names malformed settings without exposing their values", async () => {
    const handler = createHandler(
      () => {
        throw new Error("Database must not be accessed before config passes");
      },
      () => ({
        origin: "https://calendar.example",
        username: "admin",
        passwordHash: "private-invalid-value",
        production: true,
      }),
    );
    const response = await handler(
      new Request("https://calendar.example/api/calendar"),
    );
    expect(response.status).toBe(503);
    const result = await response.json();
    expect(result.error).toContain("ADMIN_PASSWORD_HASH is malformed");
    expect(result.error).toContain("21 characters received; expected 168");
    expect(result.error).toContain("scrypt prefix missing");
    expect(result.error).not.toContain("private-invalid-value");
  });
});

describe("notifications", () => {
  beforeEach(async () => {
    await db.query("TRUNCATE notices,deliveries,push_devices");
  });
  const draft = {
    id: "3497f17c-f94b-4cb7-adc6-a86787c4cf61",
    title: "Daily briefing",
    message: "Meet in the lobby",
    kind: "Daily briefing",
    priority: "General",
  };
  it("restricts publication, hides schedules and prevents duplicate sends", async () => {
    const { cookie, csrf } = await admin();
    expect((await call("announce", "POST", draft)).status).toBe(401);
    expect((await call("announce", "POST", draft, cookie)).status).toBe(403);
    const planned = {
      ...draft,
      due: new Date(Date.now() + 3600000).toISOString(),
    };
    expect((await call("announce", "POST", planned, cookie, csrf)).status).toBe(
      200,
    );
    const publicFeed = await (await call("notices")).json();
    expect(publicFeed.notices).toEqual([]);
    expect(publicFeed.scheduled).toBeUndefined();
    expect(
      (await (await call("notices", "GET", undefined, cookie)).json())
        .scheduled,
    ).toHaveLength(1);
    expect(
      (await call("cancel-notice", "POST", { id: draft.id }, cookie, csrf))
        .status,
    ).toBe(200);
    for (let i = 0; i < 2; i++)
      expect((await call("announce", "POST", draft, cookie, csrf)).status).toBe(
        200,
      );
    expect((await (await call("notices")).json()).notices).toHaveLength(1);
  });
  it("only queues changes after successful calendar saves and clears canceled reminders", async () => {
    const { cookie, csrf } = await admin();
    const { data } = await state(cookie);
    data.events = [
      {
        ...event,
        startAt: new Date(Date.now() + 7200000).toISOString(),
        endAt: new Date(Date.now() + 10800000).toISOString(),
      },
    ];
    const alert = { message: "New schedule", minutes: 30, eventId: event.id };
    const feed = async () =>
      await (await call("notices", "GET", undefined, cookie)).json();
    expect(
      (await call("state", "PUT", { revision: 6, data, alert }, cookie, csrf))
        .status,
    ).toBe(409);
    expect((await feed()).notices).toHaveLength(0);
    for (const revision of [0, 1])
      expect(
        (await call("state", "PUT", { revision, data, alert }, cookie, csrf))
          .status,
      ).toBe(200);
    expect((await feed()).notices).toHaveLength(1);
    expect((await feed()).scheduled).toHaveLength(1);
    data.events[0].status = "Canceled";
    expect(
      (await call("state", "PUT", { revision: 2, data }, cookie, csrf)).status,
    ).toBe(200);
    expect((await feed()).scheduled).toHaveLength(0);
  });
  it("rejects endpoints outside browser push services and only tests the requesting device", async () => {
    const { cookie, csrf } = await admin();
    const sub = {
      endpoint: "https://example.com/invalid",
      keys: { auth: "a".repeat(22), p256dh: "B" + "a".repeat(86) },
    };
    expect((await call("subscribe", "POST", sub)).status).toBe(400);
    sub.endpoint = "https://web.push.apple.com/example";
    expect((await call("subscribe", "POST", sub)).status).toBe(200);
    expect((await call("test-push", "POST", sub)).status).toBe(401);
    const push = await import("web-push");
    const send = vi
      .mocked(push.sendNotification)
      .mockResolvedValue({ statusCode: 201, headers: {}, body: "" });
    try {
      expect((await call("test-push", "POST", sub, cookie, csrf)).status).toBe(
        200,
      );
      expect(send).toHaveBeenCalledTimes(1);
      expect((await (await call("notices")).json()).notices).toHaveLength(0);
      await call("announce", "POST", draft, cookie, csrf);
      await call("announce", "POST", draft, cookie, csrf);
      expect(send).toHaveBeenCalledTimes(2);
      expect(
        (await (await call("notices", "GET", undefined, cookie)).json())
          .notices[0].accepted,
      ).toBe(1);
    } finally {
      send.mockReset();
    }
  });
});

it("publishes a due briefing once even when two workers run", async () => {
  const { worker } = await import("./notifications.js");
  const { cookie, csrf } = await admin();
  const draft = {
    id: crypto.randomUUID(),
    title: "Briefing",
    message: "Good morning",
    kind: "Daily briefing",
    priority: "General",
    due: new Date(Date.now() + 3600000).toISOString(),
  };
  await db.query("TRUNCATE notices,deliveries,push_devices");
  expect((await call("announce", "POST", draft, cookie, csrf)).status).toBe(
    200,
  );
  await db.query("UPDATE notices SET due=now()-interval '1 second'");
  await Promise.all([worker(db, origin, 0), worker(db, origin, 0)]);
  const published = (
    await db.query("SELECT id FROM notices WHERE published IS NOT NULL")
  ).rows;
  expect(published).toEqual([{ id: draft.id }]);
});
