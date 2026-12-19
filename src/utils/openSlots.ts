import { formatInTimeZone } from "date-fns-tz";
import type { CalendarEvent } from "../types";

// Compare the wall times shown on the grid, independent of the viewer's zone.
function gridMinute(iso: string, zone: string) {
  const local = formatInTimeZone(iso, zone, "yyyy-MM-dd'T'HH:mm:ss");
  return Date.parse(local + "Z") / 60000;
}

export function busyWindows(events: CalendarEvent[]) {
  return events
    .filter((event) => !event.allDay && event.status !== "Canceled")
    .map((event) => ({
      start: gridMinute(event.startAt, event.timeZone),
      end: gridMinute(event.endAt, event.timeZone),
    }))
    .sort((a, b) => a.start - b.start);
}

export function openSlots(
  date: string,
  first: number,
  last: number,
  busy: ReturnType<typeof busyWindows>,
) {
  const midnight = Date.parse(date + "T00:00Z") / 60000;
  const slots: { start: number; end: number; height: number }[] = [];
  let cursor = first;
  function gap(until: number) {
    while (cursor < until && cursor < last) {
      const next = (Math.floor(cursor / 15) + 1) * 15;
      slots.push({
        start: cursor,
        end: Math.min(cursor + 60, until),
        height: Math.min(next, until, last) - cursor,
      });
      cursor = next;
    }
  }
  for (const { start, end } of busy) {
    if (start >= midnight + 1440) break;
    if (end <= midnight + cursor) continue;
    gap(Math.floor(start - midnight));
    cursor = Math.ceil(end - midnight);
  }
  gap(1440);
  return slots;
}
