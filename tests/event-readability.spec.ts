import { test, expect } from "@playwright/test";
import { defaultStreams } from "../src/defaults";

test("short week events keep start times visible at desktop and mobile widths", async ({
  page,
}) => {
  const events = [
    {
      id: "brief",
      title: "One-minute arrival",
      startAt: "2027-01-11T16:00:00+01:00",
      endAt: "2027-01-11T16:01:00+01:00",
      streamIds: ["staff"],
    },
    {
      id: "media",
      title: "Spurs Media Availability",
      startAt: "2027-01-13T12:00:00+01:00",
      endAt: "2027-01-13T12:30:00+01:00",
      streamIds: ["team"],
    },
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
        role: "Admin",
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
  await expect(page.locator(".week-event")).toHaveCount(5);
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
        const title = element.querySelector("strong")!.getBoundingClientRect();
        const lines = element.parentElement!.querySelectorAll(".hour-line");
        const hour =
          lines[1].getBoundingClientRect().top -
          lines[0].getBoundingClientRect().top;
        return {
          minutes: (60 * blockRect.height) / hour,
          separate:
            title.top >= timeRect.bottom || title.left >= timeRect.right,
          inside:
            timeRect.top >= blockRect.top &&
            timeRect.bottom <= blockRect.bottom &&
            textRect.right <= blockRect.right &&
            textRect.left >= blockRect.left,
        };
      });
      if (event.id === "brief") {
        await expect(block).toHaveClass(/is-marker/);
      } else expect(bounds.inside).toBe(true);
      expect(bounds.separate).toBe(true);
      expect(bounds.minutes).toBeCloseTo(
        (Date.parse(event.endAt) - Date.parse(event.startAt)) / 60000,
        1,
      );
    }
    await page.screenshot({
      path: `.local/screenshots/event-readability-${width}.png`,
      fullPage: true,
    });
  }
  for (const density of ["compact", "comfortable"]) {
    await page.getByLabel("Calendar spacing").selectOption(density);
    const media = page
      .locator(".week-event")
      .filter({ hasText: "Spurs Media Availability" });
    const slot = page
      .locator(".week-day")
      .nth(3)
      .getByTitle("Double-click to add an event at 12:30 PM Paris time", {
        exact: true,
      });
    await expect(slot).toHaveCount(1);
    const rect = (await media.boundingBox())!;
    expect(rect.height).toBe(density === "compact" ? 30 : 39);
    expect(
      Math.abs(rect.y + rect.height - (await slot.boundingBox())!.y),
    ).toBeLessThan(1);
    await slot.dblclick();
    await expect(page.getByLabel("Starts", { exact: true })).toHaveValue(
      "2027-01-13T12:30",
    );
    await page.getByLabel("Close event", { exact: true }).click();
  }
  const arrival = page.locator(".week-event").filter({ hasText: "ARRIVAL:" });
  await expect(arrival).toHaveCSS("border-left-color", "rgb(16, 185, 129)");
  await expect(arrival.locator(".week-event-time")).toHaveText("2:50 PM CET");
  await arrival.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("shared categories retain their colors across calendar views and event details", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const event = {
    id: "shared-media",
    title: "Spurs Media Availability",
    startAt: "2027-01-13T12:00:00+01:00",
    endAt: "2027-01-13T12:30:00+01:00",
    timeZone: "Europe/Paris",
    city: "Paris",
    allDay: false,
    streamIds: ["team", "media"],
    location: "Arena",
    owner: "",
    meetingPoint: "",
    audience: "All staff",
    status: "Confirmed",
  };
  await page.route("**/api/calendar?action=state", (route) =>
    route.fulfill({
      json: {
        revision: 1,
        role: "Viewer",
        data: {
          streams: [...defaultStreams].reverse(),
          events: [
            event,
            { ...event, id: "all", title: "All day briefing", allDay: true },
          ],
          emergencySections: [],
        },
      },
    }),
  );
  await page.goto("/");
  await expect(page.locator(".launch")).toHaveCount(0);
  for (const width of [375, 402, 1920]) {
    await page.setViewportSize({ width, height: 940 });
    for (const [view, selector] of [
      ["week", ".week-event"],
      ["today", ".agenda-event"],
      ["three-day", ".compact-event"],
      ["month", ".month-event"],
    ]) {
      await page
        .getByLabel("Calendar view", { exact: true })
        .selectOption(view);
      await page.getByLabel("Date", { exact: true }).fill("2027-01-13");
      const card = page.locator(selector).filter({ hasText: event.title });
      await card.evaluate((el) =>
        el.scrollIntoView({ block: "center", inline: "center" }),
      );
      await expect(card).toHaveCSS(
        "background-image",
        /linear-gradient.*168, 85, 247.*79, 110, 247/,
      );
      await expect(card).toHaveCSS("background-size", "8px 100%");
      const dots = card.locator(".stream-dots i");
      await expect(dots).toHaveCount(2);
      await expect(dots.first()).toHaveCSS(
        "background-color",
        "rgb(168, 85, 247)",
      );
      await expect(dots.last()).toHaveCSS(
        "background-color",
        "rgb(79, 110, 247)",
      );
      if (view === "week") {
        await expect(page.locator(".all-day-event .stream-dots i")).toHaveCount(
          2,
        );
        if (width <= 402) {
          const grid = page.locator(".week-scroll");
          for (const left of [350, 10000]) {
            await grid.evaluate((el, x) => el.scrollTo(x, 360), left);
            await expect
              .poll(() => grid.evaluate((el) => el.scrollLeft))
              .toBeGreaterThan(320);
            const frame = (await grid.boundingBox())!;
            const header = (await grid
              .locator(".time-gutter-header")
              .boundingBox())!;
            const hour = (await grid
              .getByText("1 PM", { exact: true })
              .first()
              .boundingBox())!;
            expect(Math.abs(header.x - frame.x)).toBeLessThan(2);
            expect(Math.abs(header.y - frame.y)).toBeLessThan(2);
            expect(Math.abs(hour.x - frame.x)).toBeLessThan(2);
          }
          await card.scrollIntoViewIfNeeded();
        }
        await expect(card).toHaveCSS("height", "39px");
        await expect(dots.first()).toBeVisible();
        const time = await card.locator(".week-event-time").evaluate((el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return r.getBoundingClientRect().right;
        });
        expect((await dots.first().boundingBox())!.x).toBeGreaterThan(time);
      }
      await card.screenshot({
        path: `.local/screenshots/colors-${view}-${width}.png`,
      });
    }
  }
  await page.locator(".month-event").filter({ hasText: event.title }).click();
  await expect(page.locator(".stream-labels span")).toHaveText([
    "Team and Basketball Operations",
    "Media, Content, and Communications",
  ]);
});
