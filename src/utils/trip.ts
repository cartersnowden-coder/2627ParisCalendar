import { addDays, format, parseISO } from "date-fns";

export const TRIP_START = "2027-01-01";
export const TRIP_END = "2027-01-31";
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
