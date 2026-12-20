import { formatInTimeZone } from "date-fns-tz";
import type { CalendarEvent } from "../types";

export const CITY_TIME_ZONES = {
  Paris: "Europe/Paris",
  Manchester: "Europe/London",
  "San Antonio": "America/Chicago",
} as const;

export function formatEventTime(iso: string, timeZone: string): string {
  return formatInTimeZone(iso, timeZone, "h:mm a");
}

export function formatEventDate(iso: string, timeZone: string): string {
  return formatInTimeZone(iso, timeZone, "yyyy-MM-dd");
}

export function formatShortDate(iso: string, timeZone: string): string {
  return formatInTimeZone(iso, timeZone, "EEE, MMM d");
}

export function formatLongDate(iso: string, timeZone: string): string {
  return formatInTimeZone(iso, timeZone, "EEEE, MMMM d");
}

export function formatZone(iso: string, timeZone: string): string {
  return (
    new Intl.DateTimeFormat(
      timeZone === "America/Chicago" ? "en-US" : "en-GB",
      {
        timeZone,
        timeZoneName: "short",
      },
    )
      .formatToParts(new Date(iso))
      .find((part) => part.type === "timeZoneName")?.value || timeZone
  );
}

export function formatTimeRange(event: CalendarEvent): string {
  const start = formatEventTime(event.startAt, event.timeZone);
  const end = formatEventTime(event.endAt, event.timeZone);
  return `${start} - ${end} ${formatZone(event.startAt, event.timeZone)}`;
}

export function minutesInLocalDay(iso: string, timeZone: string): number {
  const hours = Number(formatInTimeZone(iso, timeZone, "H"));
  const minutes = Number(formatInTimeZone(iso, timeZone, "m"));
  return hours * 60 + minutes;
}

export function eventLocalDate(event: CalendarEvent): string {
  return formatEventDate(event.startAt, event.timeZone);
}

export function formatFlight(
  event: CalendarEvent,
): { departure: string; arrival: string } | null {
  if (!event.flight) return null;
  return {
    departure: `${formatEventTime(event.startAt, event.flight.originTimeZone)} ${formatZone(event.startAt, event.flight.originTimeZone)}`,
    arrival: `${formatEventTime(event.flight.arrivalAt, event.flight.destinationTimeZone)} ${formatZone(event.flight.arrivalAt, event.flight.destinationTimeZone)}`,
  };
}

export type SecondaryCity = "Manchester" | "San Antonio";

export function secondaryTimes(
  event: CalendarEvent,
  cities: SecondaryCity[],
): string[] {
  if (event.allDay) return [];
  return cities
    .filter((city) => CITY_TIME_ZONES[city] !== event.timeZone)
    .map((city) => {
      const zone = CITY_TIME_ZONES[city];
      const label =
        city === "Manchester" ? formatZone(event.startAt, zone) : "CT";
      const day =
        formatEventDate(event.startAt, zone) === eventLocalDate(event)
          ? ""
          : ` · ${formatShortDate(event.startAt, zone)}`;
      return `${formatEventTime(event.startAt, zone)} ${label}${day}`;
    });
}
