import {
  Bell,
  X,
  PaperPlaneTilt,
  Clock,
  SunHorizon,
} from "@phosphor-icons/react";
import { useEffect, useState, useRef } from "react";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { request } from "../api";
import type { CalendarEvent } from "../types";
import type { Announcement, Feed, Notice } from "../notices";
import { useNativeDialog } from "./useNativeDialog";
import "./notifications.css";

const paris = "Europe/Paris";
const stamp = (date: string) =>
  formatInTimeZone(date, paris, "MMM d · h:mm a") + " Paris";
const post = (action: string, data: unknown, csrf?: string) =>
  request(action, {
    method: "POST",
    headers: csrf ? { "X-CSRF-Token": csrf } : {},
    body: JSON.stringify(data),
  });
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Session only */
  }
}
function tomorrow() {
  const date = formatInTimeZone(Date.now(), paris, "yyyy-MM-dd");
  return (
    new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10) + "T07:00"
  );
}
export function useNotices(csrf?: string) {
  const [open, setOpen] = useState(false);
  const [feed, setFeed] = useState<Feed>();
  const [error, setError] = useState("");
  const version = useRef(0);
  const refresh = async () => {
    const v = ++version.current;
    try {
      const result = await request<Feed>("notices");
      if (!Array.isArray(result.notices) || !result.publicKey)
        throw new Error("Notification service unavailable");
      if (v === version.current) {
        setFeed(result);
        setError("");
      }
    } catch {
      if (v === version.current)
        setError("Notifications are unavailable. Try again shortly.");
    }
  };
  useEffect(() => {
    setFeed(undefined);
    void refresh();
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(visible, 30000);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [csrf]);
  return { feed, refresh, error, open, setOpen };
}
type Props = {
  api: ReturnType<typeof useNotices>;
  csrf?: string;
  events: CalendarEvent[];
  openEvent: (e: CalendarEvent) => void;
  ready: boolean;
};
export function Notifications({ api, csrf, events, openEvent, ready }: Props) {
  const { feed, refresh, error } = api;
  const { open, setOpen } = api;
  const [tab, setTab] = useState<"Inbox" | "Scheduled" | "Compose">("Inbox");
  const [seen, setSeen] = useState(() => read("gg-seen") || "");
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const standalone =
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone;
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  const [prompt, setPrompt] = useState(
    () =>
      standalone &&
      supported &&
      !read("gg-prompt") &&
      Notification.permission === "default",
  );
  const dialog = useNativeDialog(open);
  const newest = feed?.notices[0]?.published || "";
  const unread = feed?.notices.filter((n) => n.published! > seen).length || 0;
  const mark = () => {
    setSeen(newest);
    store("gg-seen", newest);
  };
  useEffect(() => {
    if (open && tab === "Inbox" && newest) mark();
  }, [open, newest, tab]);
  useEffect(() => {
    if (!csrf) setTab("Inbox");
  }, [csrf]);
  useEffect(() => {
    if (!supported) return;
    void navigator.serviceWorker
      .register("/notifications.js")
      .then(() => navigator.serviceWorker.ready)
      .then((r) => r.pushManager.getSubscription())
      .then((s) => {
        if (s && Notification.permission === "granted") {
          setSub(s);
          void post("subscribe", s).catch(() =>
            setStatus("Reconnect this device to receive push alerts."),
          );
        }
      })
      .catch(() => setStatus("This browser could not start notifications."));
  }, []);
  useEffect(() => {
    if (!ready || !feed) return;
    const params = new URLSearchParams(location.search);
    const id = params.get("notice");
    if (!id) return;
    history.replaceState(null, "", location.pathname);
    const selected = events.find((e) => e.id === params.get("event"));
    if (selected) {
      openEvent(selected);
      mark();
    } else setOpen(true);
  }, [ready, feed, events]);
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setStatus("");
    setFailed(false);
    try {
      const result = await work();
      setStatus(result);
      await refresh();
    } catch (e) {
      setFailed(true);
      setStatus(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const dismiss = () => {
    store("gg-prompt", "1");
    setPrompt(false);
  };
  const toggle = () =>
    run(async () => {
      if (sub) {
        await post("unsubscribe", sub);
        await sub.unsubscribe();
        setSub(null);
        return "Push notifications turned off.";
      }
      if ((await Notification.requestPermission()) !== "granted")
        throw new Error(
          "Allow notifications in your device settings to enable alerts.",
        );
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: feed!.publicKey,
      });
      await post("subscribe", subscription);
      setSub(subscription);
      dismiss();
      return "Push notifications enabled on this device.";
    });
  const close = () => {
    if (!busy) {
      setOpen(false);
      setTab("Inbox");
      setStatus("");
    }
  };
  const deviceControls = !supported ? (
    <p>
      On iPhone, add GG Calendar to your Home Screen and open it there. You can
      always read the inbox here.
    </p>
  ) : (
    <div className="notice-tools">
      <button disabled={busy || !feed} onClick={toggle}>
        {sub ? "Turn off push" : "Enable notifications"}
      </button>
      {csrf && sub && (
        <button
          disabled={busy}
          onClick={() =>
            run(async () => {
              await post("test-push", sub, csrf);
              return "Test sent to this device only.";
            })
          }
        >
          Test this device
        </button>
      )}
    </div>
  );
  return (
    <>
      <button
        className="header-icon notice-bell"
        aria-label={
          unread ? `Notifications, ${unread} unread` : "Notifications"
        }
        onClick={() => {
          setOpen(true);
          void refresh();
        }}
      >
        <Bell size={22} />
        {!!unread && <b>{unread > 99 ? "99+" : unread}</b>}
      </button>
      {prompt && feed && !open && (
        <div className="notice-prompt">
          <strong>Stay in the loop</strong>
          <p>
            Get trip announcements and reminders, even when the calendar is
            closed.
          </p>
          <button
            onClick={() => {
              dismiss();
              setOpen(true);
              void toggle();
            }}
          >
            Enable notifications
          </button>
          <button onClick={dismiss}>Maybe later</button>
        </div>
      )}
      {open && (
        <dialog
          ref={dialog}
          className="notice-dialog"
          aria-label="Notifications"
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
        >
          <header>
            <h2>Notifications</h2>
            <button
              className="icon-button"
              aria-label="Close notifications"
              onClick={close}
            >
              <X size={22} />
            </button>
          </header>
          {csrf && (
            <nav aria-label="Notification tools">
              {(["Inbox", "Scheduled", "Compose"] as const).map((t) => (
                <button
                  key={t}
                  disabled={busy}
                  aria-pressed={tab === t}
                  onClick={() => {
                    setTab(t);
                    setStatus("");
                  }}
                >
                  {t}
                </button>
              ))}
            </nav>
          )}
          <div className="notice-body">
            {error && (
              <p role="alert">
                {error} <button onClick={() => void refresh()}>Retry</button>
              </p>
            )}
            {status && <p role={failed ? "alert" : "status"}>{status}</p>}
            {!feed && !error && <p>Loading notifications…</p>}
            {feed && tab === "Inbox" && (
              <>
                <section className="notice-device">
                  <strong>
                    {sub ? "Alerts on this device" : "Get push alerts"}
                  </strong>
                  {deviceControls}
                </section>
                <h3>{csrf ? "Sent history" : "Inbox"}</h3>
                {!feed.notices.length && (
                  <p>
                    No announcements yet. Updates will appear here even if push
                    is off.
                  </p>
                )}
              </>
            )}
            {feed && csrf && tab === "Scheduled" && !feed.scheduled?.length && (
              <p>
                No scheduled notifications. Use Compose to plan a briefing or
                announcement.
              </p>
            )}
            {feed &&
              tab !== "Compose" &&
              (tab === "Inbox"
                ? feed.notices
                : csrf
                  ? feed.scheduled || []
                  : []
              ).map((n) => {
                const event = events.find((e) => e.id === n.eventId);
                return (
                  <article key={n.id} className="notice-item">
                    <small>{stamp(n.published || n.due)}</small>
                    <Preview notice={n} />
                    {event && (
                      <button
                        onClick={() => {
                          close();
                          openEvent(event);
                        }}
                      >
                        View event
                      </button>
                    )}
                    {csrf && n.published && (
                      <small>
                        {n.accepted} accepted by push services · {n.pending}{" "}
                        pending · {n.failed} failed
                      </small>
                    )}
                    {csrf && !n.published && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (confirm("Cancel this scheduled notification?"))
                            void run(async () => {
                              await post("cancel-notice", { id: n.id }, csrf);
                              return "Notification canceled.";
                            });
                        }}
                      >
                        Cancel notification
                      </button>
                    )}
                  </article>
                );
              })}
            {csrf && tab === "Compose" && feed && (
              <Composer
                events={events}
                devices={feed.devices || 0}
                busy={busy}
                submit={(data) =>
                  run(async () => {
                    await post("announce", data, csrf);
                    setTab(data.due ? "Scheduled" : "Inbox");
                    return data.due
                      ? "Scheduled for " + stamp(data.due)
                      : "Published to the inbox and queued for push.";
                  })
                }
              />
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
export function Preview({
  notice: n,
}: {
  notice: Pick<Notice, "title" | "message" | "priority" | "kind">;
}) {
  return (
    <div className={"notice-preview " + n.priority}>
      <small>
        {n.priority} · {n.kind}
      </small>
      <strong>{n.title}</strong>
      <p>{n.message}</p>
    </div>
  );
}
function Composer({
  events,
  devices,
  busy,
  submit,
}: {
  events: CalendarEvent[];
  devices: number;
  busy: boolean;
  submit: (n: Announcement) => Promise<void>;
}) {
  const [brief, setBrief] = useState(false),
    [later, setLater] = useState(false),
    [when, setWhen] = useState(tomorrow);
  const [title, setTitle] = useState(""),
    [message, setMessage] = useState(""),
    [priority, setPriority] = useState<Notice["priority"]>("General"),
    [eventId, setEventId] = useState("");
  const [id] = useState(() => crypto.randomUUID());
  const [error, setError] = useState("");
  const kind = brief ? "Daily briefing" : "Announcement";
  const effectiveTitle = title.trim() || (brief ? "Daily briefing" : "");
  return (
    <form
      className="notice-form"
      onSubmit={(e) => {
        e.preventDefault();
        const due = later ? fromZonedTime(when, paris) : undefined;
        if (due && !(due.getTime() > Date.now())) {
          setError("Choose a future date and time in Paris.");
          return;
        }
        if (!effectiveTitle || !message.trim()) {
          setError("Enter a title and message.");
          return;
        }
        if (
          !confirm(
            `${later ? "Schedule for " + stamp(due!.toISOString()) : "Publish now"}?\n\n${effectiveTitle}\n${message}\n\nPublic inbox and all subscribers (${devices} devices currently). Filters do not apply.`,
          )
        )
          return;
        void submit({
          id,
          title: effectiveTitle,
          message,
          priority,
          kind,
          due: due?.toISOString(),
          eventId: eventId || undefined,
        });
      }}
    >
      <fieldset disabled={busy}>
        <div className="notice-tools">
          {[false, true].map((b) => (
            <button
              key={String(b)}
              type="button"
              aria-pressed={brief === b}
              onClick={() => {
                setBrief(b);
                setLater(b);
                if (b) setWhen(tomorrow());
              }}
            >
              {b ? <SunHorizon /> : <PaperPlaneTilt />}
              {b ? "Daily briefing" : "Announcement"}
            </button>
          ))}
        </div>
        {brief && (
          <p>
            Write one briefing for the selected day. The default is tomorrow at
            7 AM in Paris.
          </p>
        )}
        <label>
          Title
          <input
            required={!brief}
            maxLength={80}
            placeholder={brief ? "Daily briefing" : "Transportation update"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Message
          <textarea
            required
            rows={3}
            maxLength={360}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <label>
          Priority
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Notice["priority"])}
          >
            <option>General</option>
            <option>Important</option>
            <option>Urgent</option>
          </select>
        </label>
        <label>
          Link to event
          <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">No event</option>
            {[...events]
              .sort((a, b) => a.startAt.localeCompare(b.startAt))
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {stamp(e.startAt)} · {e.title}
                </option>
              ))}
          </select>
        </label>
        <label>
          Delivery
          <select
            value={later ? "later" : "now"}
            onChange={(e) => setLater(e.target.value === "later")}
          >
            <option value="now">Send now</option>
            <option value="later">Schedule</option>
          </select>
        </label>
        {later && (
          <label>
            Date and time in Paris
            <input
              required
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </label>
        )}
        <Preview
          notice={{
            title: effectiveTitle || "Title",
            message: message || "Message preview",
            kind,
            priority,
          }}
        />
        <p>
          Public inbox · All subscribers ({devices} devices). Keep sensitive
          details out of messages. Urgent alerts do not override device
          settings.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="primary-button" type="submit">
          {later ? <Clock /> : <PaperPlaneTilt />}
          {later ? "Schedule" : "Send now"}
        </button>
      </fieldset>
    </form>
  );
}
