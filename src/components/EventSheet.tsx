import {
  AirplaneTilt,
  CalendarBlank,
  Clock,
  MapPin,
  PencilSimple,
  Trash,
  X,
} from "@phosphor-icons/react";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { useEffect, useState } from "react";
import type { CalendarEvent, EventStatus, Role, Stream } from "../types";
import { useNativeDialog } from "./useNativeDialog";
import { assignedStreams } from "../utils/streams";
import { eventSchema } from "../shared";
import {
  CITY_TIME_ZONES,
  secondaryTimes,
  type SecondaryCity,
  formatFlight,
  formatLongDate,
  formatTimeRange,
} from "../utils/time";

import type { EventAlert, Feed } from "../notices";
import { Preview } from "./Notifications";
interface Props {
  feed?: Feed;
  event: CalendarEvent | null;
  streams: Stream[];
  role: Role;
  secondaryCities: SecondaryCity[];
  mode: "view" | "edit";
  onClose: () => void;
  onEdit: () => void;
  onSave: (event: CalendarEvent, alert?: EventAlert) => Promise<void>;
  saving: boolean;
  onDelete: (eventId: string) => Promise<void>;
}

function localInput(iso: string, timeZone: string) {
  return formatInTimeZone(iso, timeZone, "yyyy-MM-dd'T'HH:mm");
}

export default function EventSheet({
  event,
  feed,
  streams,
  role,
  secondaryCities,
  mode,
  onClose,
  onEdit,
  onSave,
  onDelete,
  saving,
}: Props) {
  const [draft, setDraft] = useState<CalendarEvent | null>(event);
  const [send, setSend] = useState(false);
  const [message, setMessage] = useState("");
  const [remind, setRemind] = useState(false);
  const [minutes, setMinutes] = useState<15 | 30 | 60>(30);
  const [reminder, setReminder] = useState("");
  useEffect(() => {
    setSend(false);
    setRemind(false);
    setMessage("");
    setReminder("");
    setMinutes(30);
  }, [event, mode]);
  const [error, setError] = useState("");
  useEffect(() => setDraft(event), [event]);
  const dialogRef = useNativeDialog(Boolean(event && draft));
  if (!event || !draft) return null;
  const scheduled = feed?.scheduled?.find(
    (n) => n.kind === "Reminder" && n.eventId === draft.id,
  );
  const canRemind = !draft.allDay && draft.status !== "Canceled";
  const summary = (
    draft.title +
    " · " +
    formatInTimeZone(
      draft.startAt,
      draft.timeZone,
      draft.allDay ? "EEE, MMM d" : "EEE, MMM d · h:mm a zzz",
    )
  ).slice(0, 360);
  const updateCopy = message.trim() || summary;
  const reminderCopy = reminder.trim() || summary;
  const requestClose = () => {
    if (saving) return;
    if (
      mode === "edit" &&
      JSON.stringify(draft) !== JSON.stringify(event) &&
      !window.confirm("Discard unsaved changes?")
    )
      return;
    setError("");
    onClose();
  };
  const flight = formatFlight(event);
  const eventStreams = assignedStreams(event, streams);

  const update = <K extends keyof CalendarEvent>(
    key: K,
    value: CalendarEvent[K],
  ) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = eventSchema.safeParse(draft);
    if (!parsed.success) {
      const labels: Record<string, string> = {
        title: "Title",
        startAt: "Starts",
        endAt: "Ends",
        timeZone: "Time zone",
        city: "City",
        streamIds: "Streams",
        location: "Location",
        meetingPoint: "Meeting point",
        owner: "Owner",
        audience: "Audience",
        transportationNotes: "Transportation notes",
        gamePresentationNotes:
          "Game Presentation Transportation and Staffing notes",
        description: "Description",
        changeNote: "Change note",
      };
      setError(
        parsed.error.issues
          .map((i) => {
            const field = String(i.path[0] ?? "Event");
            return `${labels[field] ?? field}: ${i.message}`;
          })
          .join("; "),
      );
      return;
    }
    setError("");
    try {
      const schedule = remind && canRemind;
      if (
        (send || schedule) &&
        !confirm(
          `Publish to the public inbox and all subscribers (${feed?.devices ?? 0} devices currently)?${send ? "\n\nNow · " + updateCopy : ""}${schedule ? "\n\n" + minutes + " minutes before · " + reminderCopy : ""}`,
        )
      )
        return;
      await onSave(
        parsed.data,
        send || schedule
          ? {
              eventId: draft.id,
              message: send ? updateCopy : undefined,
              minutes: schedule ? minutes : undefined,
              reminder: schedule ? reminderCopy : undefined,
            }
          : undefined,
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Unable to save. Your changes remain open.",
      );
    }
  };

  const setDateTime = (key: "startAt" | "endAt", value: string) => {
    if (!value) return;
    const next = fromZonedTime(value, draft.timeZone).toISOString();
    const day = value.slice(0, 10);
    // A new event has no saved title. Time-only edits leave overnight dates intact.
    if (
      key === "startAt" &&
      !event.title &&
      day !== localInput(draft.startAt, draft.timeZone).slice(0, 10)
    ) {
      const endTime = localInput(draft.endAt, draft.timeZone).slice(10);
      setDraft({
        ...draft,
        startAt: next,
        endAt: fromZonedTime(day + endTime, draft.timeZone).toISOString(),
      });
      return;
    }
    update(key, next);
  };

  return (
    <dialog
      ref={dialogRef}
      className="sheet-backdrop event-dialog"
      aria-label={mode === "edit" ? "Event editor" : "Event details"}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && requestClose()}
    >
      <section className="event-sheet">
        <header className="sheet-header">
          <button
            type="button"
            className={mode === "view" ? "event-back-button" : "icon-button"}
            onClick={requestClose}
            aria-label="Close event"
            disabled={saving}
          >
            <X size={22} />
            {mode === "view" && <span>Close</span>}
          </button>
          {mode === "edit" ? (
            <h2 id="event-sheet-title">
              {event.title ? "Edit event" : "Create event"}
            </h2>
          ) : (
            <span>Event details</span>
          )}
          {role !== "Viewer" && mode === "view" ? (
            <button
              className="icon-button"
              onClick={onEdit}
              aria-label="Edit event"
            >
              <PencilSimple size={22} />
            </button>
          ) : (
            <span className="icon-spacer" />
          )}
        </header>
        {mode === "view" ? (
          <div className="sheet-content">
            <div className="event-hero">
              <div className="event-stream-bars">
                {eventStreams.map((stream) => (
                  <span
                    key={stream.id}
                    style={{ backgroundColor: stream.color }}
                  />
                ))}
              </div>
              <span className={`status status-${event.status.toLowerCase()}`}>
                {event.status}
              </span>
              <h2 id="event-sheet-title">{event.title}</h2>
              <p>
                <CalendarBlank size={18} />
                {formatLongDate(event.startAt, event.timeZone)}
              </p>
              <p>
                <Clock size={18} />
                {formatTimeRange(event)}
                {secondaryTimes(event, secondaryCities).map((time) => (
                  <span key={time}> ({time})</span>
                ))}
              </p>
              <p>
                <MapPin size={18} />
                {event.location}
              </p>
            </div>
            {flight && event.flight && (
              <div className="flight-card">
                <AirplaneTilt size={24} />
                <div>
                  <span>{event.flight.origin}</span>
                  <strong>{flight.departure}</strong>
                </div>
                <div className="flight-line" />
                <div>
                  <span>{event.flight.destination}</span>
                  <strong>{flight.arrival}</strong>
                </div>
              </div>
            )}
            {event.changeNote && (
              <div className="change-note">
                <strong>What changed</strong>
                <p>{event.changeNote}</p>
              </div>
            )}
            <dl className="event-details">
              <div>
                <dt>Meeting point</dt>
                <dd>{event.meetingPoint}</dd>
              </div>
              <div>
                <dt>Owner</dt>
                <dd>{event.owner}</dd>
              </div>
              <div>
                <dt>Audience</dt>
                <dd>{event.audience}</dd>
              </div>
              <div>
                <dt>Streams</dt>
                <dd className="stream-labels">
                  {eventStreams.length < 2
                    ? eventStreams[0]?.name
                    : eventStreams.map((stream) => (
                        <span
                          key={stream.id}
                          style={{
                            backgroundColor: `color-mix(in srgb, ${stream.color} 12%, white)`,
                          }}
                        >
                          <i
                            aria-hidden="true"
                            style={{ backgroundColor: stream.color }}
                          />
                          {stream.name}
                        </span>
                      ))}
                </dd>
              </div>
              {event.transportationNotes && (
                <div>
                  <dt>Transportation</dt>
                  <dd>{event.transportationNotes}</dd>
                </div>
              )}
              {event.gamePresentationNotes && (
                <div>
                  <dt>Game Presentation Transportation and Staffing notes</dt>
                  <dd className="event-logistics-note">
                    {event.gamePresentationNotes}
                  </dd>
                </div>
              )}
              {event.description && (
                <div>
                  <dt>Notes</dt>
                  <dd>{event.description}</dd>
                </div>
              )}
            </dl>
            {event.updatedAt && (
              <p className="sample-notice">
                Last updated {new Date(event.updatedAt).toLocaleString()}
              </p>
            )}
          </div>
        ) : (
          <form className="event-form" onSubmit={submit}>
            <label>
              Title
              <input
                value={draft.title}
                onChange={(e) => update("title", e.target.value)}
              />
            </label>
            <div className="form-row">
              <label>
                City
                <select
                  value={draft.city}
                  onChange={(e) => {
                    const city = e.target.value as keyof typeof CITY_TIME_ZONES;
                    update("city", city);
                    update("timeZone", CITY_TIME_ZONES[city]);
                  }}
                >
                  <option>Paris</option>
                  <option>Manchester</option>
                  <option>San Antonio</option>
                </select>
              </label>
              <label>
                Time zone
                <input
                  value={draft.timeZone}
                  onChange={(e) => update("timeZone", e.target.value)}
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                Starts
                <input
                  type="datetime-local"
                  value={localInput(draft.startAt, draft.timeZone)}
                  onChange={(e) => setDateTime("startAt", e.target.value)}
                />
              </label>
              <label>
                Ends
                <input
                  type="datetime-local"
                  value={localInput(draft.endAt, draft.timeZone)}
                  onChange={(e) => setDateTime("endAt", e.target.value)}
                />
              </label>
            </div>
            <label>
              Location (optional)
              <input
                value={draft.location}
                onChange={(e) => update("location", e.target.value)}
              />
            </label>
            <label>
              Meeting point (optional)
              <input
                value={draft.meetingPoint}
                onChange={(e) => update("meetingPoint", e.target.value)}
              />
            </label>
            <div className="form-row">
              <label>
                Owner (optional)
                <input
                  value={draft.owner}
                  onChange={(e) => update("owner", e.target.value)}
                />
              </label>
              <label>
                Audience (optional)
                <input
                  value={draft.audience}
                  onChange={(e) => update("audience", e.target.value)}
                />
              </label>
            </div>
            <label>
              Status
              <select
                value={draft.status}
                onChange={(e) =>
                  update("status", e.target.value as EventStatus)
                }
              >
                <option>Confirmed</option>
                <option>Tentative</option>
                <option>Changed</option>
                <option>Canceled</option>
              </select>
            </label>
            <fieldset>
              <legend>Streams</legend>
              <div className="stream-checkboxes">
                {streams
                  .filter(
                    (stream) =>
                      stream.active || draft.streamIds.includes(stream.id),
                  )
                  .map((stream) => (
                    <label key={stream.id}>
                      <input
                        type="checkbox"
                        checked={draft.streamIds.includes(stream.id)}
                        onChange={(e) =>
                          update(
                            "streamIds",
                            e.target.checked
                              ? [...draft.streamIds, stream.id]
                              : draft.streamIds.filter(
                                  (id) => id !== stream.id,
                                ),
                          )
                        }
                      />
                      <span style={{ backgroundColor: stream.color }} />
                      {stream.name}
                    </label>
                  ))}
              </div>
            </fieldset>
            <label>
              Transportation notes
              <textarea
                value={draft.transportationNotes ?? ""}
                onChange={(e) => update("transportationNotes", e.target.value)}
              />
            </label>
            <label>
              Game Presentation Transportation and Staffing notes
              <textarea
                value={draft.gamePresentationNotes ?? ""}
                onChange={(e) => update("gamePresentationNotes", e.target.value)}
              />
            </label>
            <label>
              Description
              <textarea
                value={draft.description ?? ""}
                onChange={(e) => update("description", e.target.value)}
              />
            </label>
            <label>
              Change note
              <textarea
                value={draft.changeNote ?? ""}
                onChange={(e) => update("changeNote", e.target.value)}
              />
            </label>
            <fieldset className="event-notices">
              <legend>Notifications</legend>
              {scheduled && (
                <p>
                  Reminder scheduled {scheduled.minutes} minutes before the
                  event.{" "}
                  {canRemind && draft.startAt === event.startAt
                    ? "Choose a new reminder to replace it."
                    : "Saving cancels the previous reminder."}
                </p>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={send}
                  disabled={feed?.devices === undefined}
                  onChange={(e) => setSend(e.target.checked)}
                />
                Notify everyone on save
              </label>
              {send && (
                <>
                  <label>
                    Update message
                    <textarea
                      maxLength={360}
                      value={message}
                      placeholder={summary}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </label>
                  <Preview
                    notice={{
                      priority: "Important",
                      kind: "Event update",
                      title:
                        draft.status === "Canceled"
                          ? "Event canceled"
                          : "Schedule update",
                      message: updateCopy,
                    }}
                  />
                </>
              )}
              {canRemind && (
                <label>
                  <input
                    type="checkbox"
                    disabled={feed?.devices === undefined}
                    checked={remind}
                    onChange={(e) => setRemind(e.target.checked)}
                  />
                  Send a reminder
                </label>
              )}
              {remind && canRemind && (
                <>
                  <label>
                    Remind everyone
                    <select
                      value={minutes}
                      onChange={(e) =>
                        setMinutes(Number(e.target.value) as 15 | 30 | 60)
                      }
                    >
                      {[15, 30, 60].map((m) => (
                        <option key={m} value={m}>
                          {m} minutes before
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Reminder message
                    <textarea
                      maxLength={360}
                      value={reminder}
                      placeholder={summary}
                      onChange={(e) => setReminder(e.target.value)}
                    />
                  </label>
                  <Preview
                    notice={{
                      priority: "General",
                      kind: "Reminder",
                      title: "Event reminder",
                      message: reminderCopy,
                    }}
                  />
                </>
              )}
              {(send || remind) && (
                <p>
                  Visible to everyone with the calendar link. Omit sensitive
                  details.
                </p>
              )}
            </fieldset>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-actions">
              {event.title ? (
                <button
                  type="button"
                  className="danger-button"
                  disabled={saving}
                  onClick={async () => {
                    if (
                      window.confirm(
                        "Delete this event from the shared calendar?",
                      )
                    ) {
                      try {
                        await onDelete(event.id);
                      } catch (e) {
                        setError(
                          e instanceof Error
                            ? e.message
                            : "Unable to delete event.",
                        );
                      }
                    }
                  }}
                >
                  <Trash size={18} />
                  Delete
                </button>
              ) : (
                <button
                  type="button"
                  className="secondary-button"
                  disabled={saving}
                  onClick={requestClose}
                >
                  Cancel
                </button>
              )}{" "}
              <button
                className="primary-button"
                type="submit"
                disabled={saving}
              >
                {saving ? "Saving…" : "Save event"}
              </button>
            </div>
          </form>
        )}
        {mode === "view" && (
          <footer className="event-details-footer">
            <button
              type="button"
              className="secondary-button full-button"
              onClick={requestClose}
            >
              Back to calendar
            </button>
          </footer>
        )}
      </section>
    </dialog>
  );
}
