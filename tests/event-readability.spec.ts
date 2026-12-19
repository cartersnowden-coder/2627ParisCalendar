import { test, expect } from "@playwright/test";
import { defaultStreams } from "../src/defaults";

test("short week events keep start times visible at desktop and mobile widths", async ({
  page,
}) => {
  const events = [
    {
      id: "arrival",
      title:
        "ARRIVAL: Spurs Business Charter with a very long operational title",
      startAt: "2027-01-11T14:50:00+01:00",
      endAt: "2027-01-11T15:10:00+01:00",
      streamIds: ["staff"],
    },
    {
      id: "departure",
      title: "DEPARTURE: Business Charter to Paris",
      startAt: "2027-01-10T21:00:00+01:00",
      endAt: "2027-01-10T22:00:00+01:00",
      streamIds: ["travel"],
    },
    {
      id: "rehearsal",
      title: "Game Pres Rehearsals",
      startAt: "2027-01-12T14:00:00+01:00",
      endAt: "2027-01-12T19:00:00+01:00",
      streamIds: ["entertainment"],
    },
  ].map((event) => ({
    ...event,
    timeZone: "Europe/Paris",
    city: "Paris",
    allDay: false,
    location: "",
    meetingPoint: "",
    owner: "",
    audience: "All staff",
    status: "Confirmed",
  }));
  await page.route("**/api/calendar?action=state", (route) =>
    route.fulfill({
      json: {
        revision: 1,
        role: "Viewer",
        updatedAt: "2026-12-18T00:00:00Z",
        data: {
          events,
          streams: defaultStreams.map((stream) =>
            stream.id === "staff" ? { ...stream, color: "#4B6B58" } : stream,
          ),
          emergencySections: [],
        },
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel("Date", { exact: true }).fill("2027-01-08");
  await page.getByLabel("Calendar view", { exact: true }).selectOption("week");
  await expect(page.locator(".week-event")).toHaveCount(3);
  for (const width of [375, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1100 });
    for (const event of events) {
      const block = page
        .locator(".week-event")
        .filter({ hasText: event.title });
      await block.scrollIntoViewIfNeeded();
      const time = block.locator(".week-event-time");
      await expect(time).toBeVisible();
      const bounds = await block.evaluate((element) => {
        const blockRect = element.getBoundingClientRect();
        const time = element.querySelector(".week-event-time")!;
        const timeRect = time.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(time);
        const textRect = range.getBoundingClientRect();
        return {
          inside:
            timeRect.top >= blockRect.top &&
            timeRect.bottom <= blockRect.bottom &&
            textRect.right <= blockRect.right &&
            textRect.left >= blockRect.left,
          titleTop: element.querySelector("strong")!.getBoundingClientRect()
            .top,
          timeBottom: timeRect.bottom,
        };
      });
      expect(bounds.inside).toBe(true);
      expect(bounds.titleTop).toBeGreaterThanOrEqual(bounds.timeBottom);
    }
    await page.screenshot({
      path: `.local/screenshots/event-readability-${width}.png`,
      fullPage: true,
    });
  }
  const arrival = page.locator(".week-event").filter({ hasText: "ARRIVAL:" });
  await expect(arrival).toHaveCSS("border-left-color", "rgb(16, 185, 129)");
  await expect(arrival.locator(".week-event-time")).toHaveText("2:50 PM CET");
  await arrival.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
