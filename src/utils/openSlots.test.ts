import { describe, expect, it } from "vitest";
import { busyWindows, openSlots } from "./openSlots";
import type { CalendarEvent } from "../types";

const date = "2027-01-10";
const midnight = Date.parse(date + "T00:00Z") / 60000;
const day = (ranges: number[][]) =>
  openSlots(
    date,
    420,
    1380,
    ranges.map(([start, end]) => ({
      start: midnight + start,
      end: midnight + end,
    })),
  );
describe("Week creation slots", () => {
  it("shortens the draft at the next booking and resumes after short overlapping events", () => {
    const slots = day([
      [550, 560],
      [552, 567],
    ]);
    expect(slots.find((s) => s.start === 540)).toEqual({
      start: 540,
      end: 550,
      height: 10,
    });
    expect(slots.some((s) => s.start >= 550 && s.start < 567)).toBe(false);
    expect(slots.find((s) => s.start === 567)).toEqual({
      start: 567,
      height: 3,
      end: 627,
    });
  });
  it("handles overnight bookings and ignores the extra canvas padding", () => {
    const slots = day([
      [-10, 490],
      [1400, 1500],
    ]);
    expect(slots[0].start).toBe(490);
    expect(slots.at(-1)).toEqual({ start: 1365, height: 15, end: 1400 });
    expect(day([[-10, 1500]])).toEqual([]);
  });
  it("uses local wall times and skips canceled and all-day entries", () => {
    const event = {
      startAt: date + "T14:00Z",
      endAt: date + "T15:00Z",
      timeZone: "America/Chicago",
      status: "Confirmed",
      allDay: false,
    } as CalendarEvent;
    expect(
      busyWindows([
        event,
        { ...event, status: "Canceled" },
        { ...event, allDay: true },
      ]),
    ).toEqual([{ start: midnight + 480, end: midnight + 540 }]);
  });
});
