import { assignedStreams } from "../utils/streams";
import { useEffect, useRef, useMemo, type CSSProperties } from "react";
import { busyWindows, openSlots } from "../utils/openSlots";
import { CalendarBlank, CaretRight, MapPin } from "@phosphor-icons/react";
import {
  addDays,
  format,
  parseISO,
  startOfMonth,
  getDaysInMonth,
} from "date-fns";
import type { CalendarEvent, Stream } from "../types";
import { defaultStreams } from "../defaults";
import { assignOverlapLanes } from "../utils/overlap";
import { TRIP_START, TRIP_END, tripWeekDates } from "../utils/trip";
import {
  eventLocalDate,
  secondaryTimes,
  type SecondaryCity,
  formatEventDate,
  formatEventTime,
  formatZone,
  minutesInLocalDay,
} from "../utils/time";

interface ViewProps {
  now?: string;
  events: CalendarEvent[];
  streams: Stream[];
  selectedDate: string;
  secondaryCities: SecondaryCity[];
  density?: "comfortable" | "compact";
  onEventClick: (event: CalendarEvent) => void;
  onDayClick: (date: string) => void;
}
const categoryNames: Record<string, string> = {
  team: "Team ops",
  travel: "Travel",
  staff: "Staff ops",
  partners: "Partners & VIP",
  community: "Community",
  media: "Media",
  entertainment: "Game presentation",
  security: "Security & facilities",
};
function colorBands(tags: Stream[]) {
  if (tags.length < 2) return tags[0]?.color || "#647D96";
  const stops = tags.map(
    ({ color }, i) =>
      `${color} ${(100 * i) / tags.length}% ${(100 * (i + 1)) / tags.length}%`,
  );
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

function cardColors(tags: Stream[], tint?: number): CSSProperties {
  const primary = tags[0]?.color || "#647D96";
  const multi = tags.length > 1;
  return {
    borderLeftColor: multi ? "transparent" : tags[0]?.color,
    ...(tint !== undefined && {
      backgroundColor: tint
        ? `color-mix(in srgb, ${primary} ${tint}%, white)`
        : "transparent",
    }),
    ...(multi && {
      "--dots-space": tags.length <= 8 ? `${tags.length * 11 + 6}px` : "0px",
      backgroundImage: colorBands(tags),
      backgroundOrigin: "border-box",
      backgroundRepeat: "no-repeat",
      backgroundSize: "var(--stream-bar-width) 100%",
    }),
  };
}

function StreamDots({ tags }: { tags: Stream[] }) {
  if (tags.length < 2) return null;
  return (
    <i aria-hidden="true" className="stream-dots">
      {tags.map((tag) => (
        <i key={tag.id} style={{ backgroundColor: tag.color }} />
      ))}
    </i>
  );
}

function categoryLabel(event: CalendarEvent, streams: Stream[]) {
  return assignedStreams(event, streams)
    .map((stream) =>
      defaultStreams.some(
        (original) =>
          original.id === stream.id && original.name === stream.name,
      )
        ? categoryNames[stream.id] || stream.name
        : stream.name,
    )
    .join(" · ");
}
function startLabel(event: CalendarEvent) {
  return event.allDay
    ? "All day"
    : formatEventTime(event.startAt, event.timeZone);
}
function zoneLabel(event: CalendarEvent) {
  return `${event.city} · ${formatZone(event.startAt, event.timeZone)}`;
}
function eventDescription(
  event: CalendarEvent,
  streams: Stream[],
  secondaryCities: SecondaryCity[],
) {
  return [
    event.allDay
      ? startLabel(event)
      : `${startLabel(event)} – ${formatEventTime(event.endAt, event.timeZone)}`,
    event.title,
    zoneLabel(event),
    event.location,
    categoryLabel(event, streams),
    event.status,
    ...secondaryTimes(event, secondaryCities),
  ]
    .filter(Boolean)
    .join(", ");
}
export function EventStatus({ status }: { status: CalendarEvent["status"] }) {
  return status === "Confirmed" ? null : (
    <span className={`status status-${status.toLowerCase()}`}>{status}</span>
  );
}
function sortedDayEvents(events: CalendarEvent[], date: string) {
  return events
    .filter((event) => eventLocalDate(event) === date)
    .sort(
      (a, b) =>
        Number(b.allDay) - Number(a.allDay) ||
        Date.parse(a.startAt) - Date.parse(b.startAt),
    );
}

export function TodayView({
  events,
  streams,
  selectedDate,
  secondaryCities,
  onEventClick,
  onDayClick,
  now = new Date().toISOString(),
}: ViewProps) {
  const dayEvents = sortedDayEvents(events, selectedDate);
  const nextDay =
    !dayEvents.length &&
    events
      .filter((event) => event.status !== "Canceled")
      .map(eventLocalDate)
      .filter((date) => date > selectedDate)
      .sort()[0];
  const nextId = dayEvents.find(
    (event) =>
      !event.allDay &&
      event.status !== "Canceled" &&
      Date.parse(event.startAt) > Date.parse(now),
  )?.id;
  return (
    <section className="today-view" aria-label="Selected day agenda">
      <h2 className="sr-only">Daily agenda</h2>
      {dayEvents.length === 0 ? (
        <div className="empty-state">
          <CalendarBlank size={36} aria-hidden="true" />
          <h2>No events scheduled</h2>
          {nextDay ? (
            <button className="next-day" onClick={() => onDayClick(nextDay)}>
              Next events · {format(parseISO(nextDay), "EEE, MMM d")}{" "}
              <CaretRight />
            </button>
          ) : (
            <p>Choose another date or clear your filters.</p>
          )}
        </div>
      ) : (
        <div className="agenda-list">
          {dayEvents.map((event) => {
            const tags = assignedStreams(event, streams);
            const ongoing =
              !event.allDay &&
              event.status !== "Canceled" &&
              Date.parse(event.startAt) <= Date.parse(now) &&
              Date.parse(event.endAt) > Date.parse(now);
            return (
              <button
                className={`agenda-event ${event.status === "Canceled" ? "is-canceled" : ""}`}
                key={event.id}
                onClick={() => onEventClick(event)}
                style={tags.length > 1 ? cardColors(tags, 6) : undefined}
              >
                <StreamDots tags={tags} />
                <span
                  className="agenda-rail"
                  style={{
                    backgroundColor:
                      tags.length === 1 ? tags[0].color : undefined,
                  }}
                />
                <span className="agenda-time">
                  <strong>{startLabel(event)}</strong>
                  <small>{zoneLabel(event)}</small>
                  {secondaryTimes(event, secondaryCities).map((time) => (
                    <small className="secondary-time" key={time}>
                      {time}
                    </small>
                  ))}
                </span>
                <span className="agenda-content">
                  <span className="agenda-title-row">
                    <strong>{event.title}</strong>
                    <EventStatus status={event.status} />
                    {(ongoing || event.id === nextId) && (
                      <span className="up-next">
                        {ongoing ? "Now" : "Next"}
                      </span>
                    )}
                  </span>
                  <span className="agenda-meta">
                    <MapPin size={16} aria-hidden="true" />
                    {event.location || "Location to be confirmed"}
                  </span>
                  <span className="stream-name">
                    {categoryLabel(event, streams)}
                  </span>
                  {event.owner && (
                    <span className="agenda-owner">Owner: {event.owner}</span>
                  )}
                </span>
                <CaretRight
                  className="agenda-caret"
                  size={20}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function WeekView({
  events,
  allEvents,
  onCreate,
  streams,
  selectedDate,
  secondaryCities,
  density = "comfortable",
  onEventClick,
  onDayClick,
  now = new Date().toISOString(),
}: ViewProps & {
  allEvents: CalendarEvent[];
  onCreate?: (date: string, start: number, end: number) => void;
}) {
  const busy = useMemo(
    () => (onCreate ? busyWindows(allEvents) : []),
    [allEvents, Boolean(onCreate)],
  );
  const dates = tripWeekDates(selectedDate);
  const weekEvents = events.filter((event) =>
    dates.includes(eventLocalDate(event)),
  );
  const timedEvents = weekEvents.filter((event) => !event.allDay);
  const pixelsPerMinute = density === "comfortable" ? 1.3 : 1;
  const startMinute = Math.min(
    7 * 60,
    ...timedEvents.map(
      (event) =>
        Math.floor(minutesInLocalDay(event.startAt, event.timeZone) / 60) * 60,
    ),
  );
  const endMinute = Math.max(
    23 * 60,
    ...timedEvents.map((event) =>
      eventLocalDate(event) !== formatEventDate(event.endAt, event.timeZone)
        ? 24 * 60
        : Math.ceil(minutesInLocalDay(event.endAt, event.timeZone) / 60) * 60,
    ),
  );
  const canvasHeight = (endMinute - startMinute) * pixelsPerMinute;
  const hours = Array.from(
    { length: (endMinute - startMinute) / 60 },
    (_, i) => startMinute / 60 + i,
  );
  const days = dates.map((date) => {
    const all = sortedDayEvents(weekEvents, date);
    // Reserve a lane for a one-line label without changing the booking's height.
    const lanes = assignOverlapLanes(
      all.filter((event) => !event.allDay),
      16 / pixelsPerMinute,
    );
    return {
      date,
      all,
      allDay: all.filter((event) => event.allDay),
      lanes,
      width: Math.max(120, ...lanes.map((item) => item.laneCount * 132)),
    };
  });
  const gutterWidth = "64px";
  const dayWidths = days.map((day) => `max(var(--day-min), ${day.width}px)`);
  const allDayHeight =
    Math.max(0, ...days.map((day) => day.allDay.length)) * 62;
  const parisDate = formatEventDate(now, "Europe/Paris");
  const nowMinute = minutesInLocalDay(now, "Europe/Paris");
  return (
    <section className="week-view" aria-label="Week calendar">
      <h2 className="sr-only">Week schedule</h2>
      <p className="grid-help">Select a day to open its agenda.</p>
      <div
        className={`week-scroll density-${density}`}
        tabIndex={0}
        aria-label="Scrollable week time grid"
      >
        <div
          className="week-grid"
          style={{
            // Keep the sticky gutter inside its containing block through Saturday.
            minWidth: `calc(${gutterWidth} + ${dayWidths.join(" + ")})`,
            gridTemplateColumns: `${gutterWidth} ${dayWidths.map((width) => `minmax(${width}, 1fr)`).join(" ")}`,
          }}
        >
          <div className="time-gutter" aria-hidden="true">
            <div className="time-gutter-header">
              Local
              <br />
              time
            </div>
            {allDayHeight > 0 && (
              <div className="all-day-label" style={{ height: allDayHeight }}>
                All day
              </div>
            )}
            <div
              className="time-gutter-canvas"
              style={{ height: canvasHeight }}
            >
              {hours.map((hour) => (
                <span
                  key={hour}
                  style={{ top: (hour * 60 - startMinute) * pixelsPerMinute }}
                >
                  {hour % 12 || 12} {hour >= 12 ? "PM" : "AM"}
                </span>
              ))}
            </div>
          </div>
          {days.map(({ date, all, allDay, lanes }) => (
            <article
              className={`week-day ${date === selectedDate ? "is-selected" : ""} ${date < TRIP_START || date > TRIP_END ? "is-outside-trip" : ""}`}
              key={date}
            >
              <header>
                <button
                  onClick={() => onDayClick(date)}
                  disabled={date < TRIP_START || date > TRIP_END}
                  aria-label={`Open ${date} agenda`}
                  aria-current={date === selectedDate ? "date" : undefined}
                >
                  <span>{format(parseISO(date), "EEE")}</span>
                  <strong>{format(parseISO(date), "d")}</strong>
                  <small>
                    {all.length} {all.length === 1 ? "event" : "events"}
                  </small>
                </button>
              </header>
              {allDayHeight > 0 && (
                <div className="week-all-day" style={{ height: allDayHeight }}>
                  {allDay.map((event) => {
                    const tags = assignedStreams(event, streams);
                    return (
                      <button
                        className="all-day-event"
                        key={event.id}
                        style={cardColors(
                          tags,
                          tags.length > 1 ? 12 : undefined,
                        )}
                        aria-label={eventDescription(
                          event,
                          streams,
                          secondaryCities,
                        )}
                        onClick={() => onEventClick(event)}
                        title={eventDescription(
                          event,
                          streams,
                          secondaryCities,
                        )}
                      >
                        <StreamDots tags={tags} />
                        <strong>{event.title}</strong>
                        <EventStatus status={event.status} />
                      </button>
                    );
                  })}
                </div>
              )}
              <div
                className="week-day-canvas"
                style={{
                  height: canvasHeight,
                  backgroundSize: `100% ${60 * pixelsPerMinute}px`,
                }}
              >
                {hours.map((hour) => (
                  <div
                    className="hour-line"
                    key={hour}
                    style={{ top: (hour * 60 - startMinute) * pixelsPerMinute }}
                  />
                ))}
                {onCreate &&
                  date >= TRIP_START &&
                  date <= TRIP_END &&
                  openSlots(date, startMinute, endMinute, busy).map(
                    ({ start, end, height }) => {
                      const time =
                        (Math.floor(start / 60) % 12 || 12) +
                        ":" +
                        String(start % 60).padStart(2, "0") +
                        (start < 720 ? " AM" : " PM");
                      return (
                        <div
                          key={start}
                          className="open-slot"
                          aria-hidden="true"
                          title={`Double-click to add an event at ${time} Paris time`}
                          style={{
                            top: (start - startMinute) * pixelsPerMinute,
                            height: height * pixelsPerMinute,
                          }}
                          onDoubleClick={() => onCreate(date, start, end)}
                        >
                          <span>+ {time}</span>
                        </div>
                      );
                    },
                  )}
                {date === parisDate &&
                  nowMinute >= startMinute &&
                  nowMinute < endMinute && (
                    <div
                      className="now-line"
                      style={{
                        top: (nowMinute - startMinute) * pixelsPerMinute,
                      }}
                    >
                      <span>
                        Paris now · {formatEventTime(now, "Europe/Paris")}
                      </span>
                    </div>
                  )}
                {lanes.map(({ event, lane, laneCount }) => {
                  const tags = assignedStreams(event, streams);
                  const top =
                    (minutesInLocalDay(event.startAt, event.timeZone) -
                      startMinute) *
                    pixelsPerMinute;
                  const remaining =
                    24 * 60 - minutesInLocalDay(event.startAt, event.timeZone);
                  const duration = Math.min(
                    remaining,
                    (Date.parse(event.endAt) - Date.parse(event.startAt)) /
                      60000,
                  );
                  const height = duration * pixelsPerMinute;
                  const size =
                    height < 30
                      ? "is-inline"
                      : height < 56
                        ? "is-short"
                        : height < 140
                          ? "is-compact"
                          : "";
                  const extraTimes = secondaryTimes(event, secondaryCities);
                  const description = eventDescription(
                    event,
                    streams,
                    secondaryCities,
                  );
                  return (
                    <button
                      key={event.id}
                      className={`week-event ${size} ${height < 16 ? "is-marker" : ""} ${event.status === "Canceled" ? "is-canceled" : ""}`}
                      style={{
                        top,
                        height,
                        left: `calc(${(lane / laneCount) * 100}% + 3px)`,
                        width: `calc(${100 / laneCount}% - 6px)`,
                        ...cardColors(tags, height < 16 ? 0 : 19),
                        ...(height < 16 && top + 16 > canvasHeight
                          ? { alignItems: "flex-end" }
                          : {}),
                      }}
                      onClick={() => onEventClick(event)}
                      aria-label={description}
                      title={description}
                    >
                      <StreamDots tags={tags} />
                      <span className="week-event-time">
                        {startLabel(event)}{" "}
                        <span className="event-zone">
                          {formatZone(event.startAt, event.timeZone)}
                        </span>
                      </span>
                      <strong>{event.title}</strong>
                      {height >=
                        (extraTimes.length
                          ? 84 + 16 * (extraTimes.length - 1)
                          : 56) &&
                        (event.status !== "Confirmed" ? (
                          <EventStatus status={event.status} />
                        ) : (
                          <span className="week-category">
                            {categoryLabel(event, streams)}
                          </span>
                        ))}
                      {extraTimes.map(
                        (time, index) =>
                          height >= 56 + index * 16 && (
                            <span key={time} className="week-central">
                              {time}
                            </span>
                          ),
                      )}
                      {height >= 140 && (
                        <span className="week-event-details">
                          {event.location || "Location to be confirmed"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function UpcomingView(props: ViewProps & { dates: string[] }) {
  const today = formatEventDate(
    props.now ?? new Date().toISOString(),
    "Europe/Paris",
  );
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = document.querySelector(".brand-header");
    if (!header) return;
    const observer = new ResizeObserver(() => {
      section.current?.style.setProperty(
        "--header-height",
        `${header.getBoundingClientRect().height}px`,
      );
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  return (
    <section
      ref={section}
      className="upcoming-view"
      aria-label="Upcoming five-day schedule"
    >
      <div className="upcoming-columns">
        {props.dates.map((date) => {
          const events = sortedDayEvents(props.events, date);
          const isToday = date === today;
          return (
            <article key={date} aria-current={isToday ? "date" : undefined}>
              <h2>
                {isToday ? "Today" : format(parseISO(date), "EEE")},{" "}
                {format(parseISO(date), "MMM d")}
              </h2>
              {events.length === 0 && (
                <p className="empty-day">
                  {date > TRIP_END
                    ? "Outside trip calendar"
                    : "No events scheduled"}
                </p>
              )}
              {events.map((event) => {
                const tags = assignedStreams(event, props.streams);
                return (
                  <button
                    className={`compact-event ${event.status === "Canceled" ? "is-canceled" : ""}`}
                    key={event.id}
                    onClick={() => props.onEventClick(event)}
                    style={cardColors(tags, 10)}
                  >
                    <StreamDots tags={tags} />
                    <span className="compact-time">
                      {startLabel(event)} · {zoneLabel(event)}
                    </span>
                    <strong>{event.title}</strong>
                    <span>{event.location || "Location to be confirmed"}</span>
                    <small>{categoryLabel(event, props.streams)}</small>
                    <EventStatus status={event.status} />
                    {secondaryTimes(event, props.secondaryCities).map(
                      (time) => (
                        <small key={time}>{time}</small>
                      ),
                    )}
                  </button>
                );
              })}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function MonthView({
  events,
  streams,
  selectedDate,
  secondaryCities,
  onEventClick,
  onDayClick,
}: ViewProps) {
  const monthStart = startOfMonth(parseISO(TRIP_START));
  const cells: Array<string | null> = Array(
    Number(format(monthStart, "i")) % 7,
  ).fill(null);
  for (let day = 1; day <= getDaysInMonth(monthStart); day++)
    cells.push(format(addDays(monthStart, day - 1), "yyyy-MM-dd"));
  while (cells.length % 7) cells.push(null);
  const days = cells.map((date) =>
    date ? { date, dayEvents: sortedDayEvents(events, date) } : null,
  );
  return (
    <section className="month-view" aria-label="Month calendar">
      <h2 className="sr-only">Month schedule</h2>
      <p className="grid-help">Select a date to open its full agenda.</p>
      <div
        className="month-scroll"
        tabIndex={0}
        aria-label="Scrollable month calendar"
      >
        <div className="month-weekdays" aria-hidden="true">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="month-overview">
          {days.map((day, index) =>
            day ? (
              <button
                key={day.date}
                onClick={() => onDayClick(day.date)}
                aria-current={day.date === selectedDate ? "date" : undefined}
                aria-label={`Open ${day.date} agenda`}
                aria-description={`${day.dayEvents.length} ${day.dayEvents.length === 1 ? "event" : "events"}`}
              >
                {Number(day.date.slice(-2))}
                <span aria-hidden="true">
                  {day.dayEvents.slice(0, 3).map((event) => (
                    <i
                      key={event.id}
                      style={{
                        background: colorBands(assignedStreams(event, streams)),
                      }}
                    />
                  ))}
                </span>
              </button>
            ) : (
              <span key={index} />
            ),
          )}
        </div>
        <div className="month-grid">
          {days.map((day, index) => {
            if (!day)
              return (
                <div className="month-cell is-empty" key={`empty-${index}`} />
              );
            const { date, dayEvents } = day;
            return (
              <article
                className={`month-cell ${date === selectedDate ? "is-selected" : ""}`}
                key={date}
              >
                <button
                  className="month-date"
                  onClick={() => onDayClick(date)}
                  aria-label={`Open ${date} agenda`}
                  aria-current={date === selectedDate ? "date" : undefined}
                >
                  {Number(date.slice(-2))}
                </button>
                <h3 className="month-prefix">
                  {format(parseISO(date), "EEEE, MMM d")}
                </h3>
                <div className="month-events">
                  {dayEvents.slice(0, 3).map((event) => {
                    const tags = assignedStreams(event, streams);
                    return (
                      <button
                        className={`month-event ${event.status === "Canceled" ? "is-canceled" : ""}`}
                        key={event.id}
                        onClick={() => onEventClick(event)}
                        style={cardColors(tags, 14)}
                        title={eventDescription(
                          event,
                          streams,
                          secondaryCities,
                        )}
                        aria-label={eventDescription(
                          event,
                          streams,
                          secondaryCities,
                        )}
                      >
                        <StreamDots tags={tags} />
                        <span>
                          {startLabel(event)}
                          {!event.allDay &&
                            ` ${formatZone(event.startAt, event.timeZone)}`}
                        </span>
                        <strong>{event.title}</strong>
                        {secondaryTimes(event, secondaryCities).map((time) => (
                          <small key={time}>{time}</small>
                        ))}
                        <small>{categoryLabel(event, streams)}</small>
                        <EventStatus status={event.status} />
                      </button>
                    );
                  })}
                  {dayEvents.length > 3 && (
                    <button
                      className="more-events"
                      onClick={() => onDayClick(date)}
                    >
                      +{dayEvents.length - 3} more
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
