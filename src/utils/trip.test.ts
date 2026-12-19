import { describe, expect, it } from "vitest";
import { tripDate, tripDates, tripWeekDates, DEFAULT_WEEK_START } from "./trip";

describe("January 2027 calendar bounds", () => {
  it("keeps dates inside January across month and year boundaries", () => {
    expect(tripDate("2026-12-31")).toBe("2027-01-01");
    expect(tripDate("2027-02-01")).toBe("2027-01-31");
    expect(tripDate("2027-01-15")).toBe("2027-01-15");
  });
  it("keeps full week and three-day windows inside January", () => {
    expect(tripDates("2026-12-29", 7)).toEqual([
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
    ]);
    expect(tripDates("2027-01-31", 3)).toEqual([
      "2027-01-29",
      "2027-01-30",
      "2027-01-31",
    ]);
    expect(tripDates("2027-01-31", 7)).toHaveLength(7);
    expect(tripDates("2027-01-31", 7)[0]).toBe("2027-01-25");
  });
});

describe("Sunday–Saturday weeks", () => {
  it("opens the trip week on January 10", () => {
    expect(tripWeekDates(DEFAULT_WEEK_START)).toEqual([
      "2027-01-10",
      "2027-01-11",
      "2027-01-12",
      "2027-01-13",
      "2027-01-14",
      "2027-01-15",
      "2027-01-16",
    ]);
  });
  it("anchors any selected weekday to Sunday", () => {
    expect(tripWeekDates("2027-01-13")[0]).toBe("2027-01-10");
    expect(tripWeekDates("2027-01-16")[6]).toBe("2027-01-16");
    expect(tripWeekDates("2027-01-17")[0]).toBe("2027-01-17");
  });
  it("preserves full weeks across month boundaries", () => {
    expect(tripWeekDates("2027-01-01")[0]).toBe("2026-12-27");
    expect(tripWeekDates("2027-01-01")[6]).toBe("2027-01-02");
    expect(tripWeekDates("2027-01-31")[0]).toBe("2027-01-31");
    expect(tripWeekDates("2027-01-31")[6]).toBe("2027-02-06");
  });
});
