import { formatInTimeZone } from "date-fns-tz";
import { addDays, format, parseISO, startOfWeek } from "date-fns";

export const TRIP_START = "2027-01-01";
export const TRIP_END = "2027-01-31";
export const DEFAULT_WEEK_START = "2027-01-10";
export const DEFAULT_AGENDA_START = "2027-01-10";
export function defaultAgendaDate(now = new Date()) {
  const today = formatInTimeZone(now, "Europe/Paris", "yyyy-MM-dd");
  return today < DEFAULT_AGENDA_START ? DEFAULT_AGENDA_START : tripDate(today);
}
export function tripDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < TRIP_START) return TRIP_START;
  return date > TRIP_END ? TRIP_END : date;
}
export function tripDates(start: string, count: number) {
  const latest = format(addDays(parseISO(TRIP_END), 1 - count), "yyyy-MM-dd");
  const first = tripDate(start) > latest ? latest : tripDate(start);
  return Array.from({ length: count }, (_, index) =>
    format(addDays(parseISO(first), index), "yyyy-MM-dd"),
  );
}

// Keep complete Sunday–Saturday weeks, including adjacent dates at month edges.
export function tripWeekDates(date: string) {
  const sunday = startOfWeek(parseISO(tripDate(date)), { weekStartsOn: 0 });
  return Array.from({ length: 7 }, (_, index) =>
    format(addDays(sunday, index), "yyyy-MM-dd"),
  );
}
