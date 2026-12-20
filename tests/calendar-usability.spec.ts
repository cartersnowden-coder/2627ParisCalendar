import { test, expect } from "@playwright/test";
import { defaultStreams } from "../src/defaults";
import type { CalendarEvent } from "../src/types";
import AxeBuilder from "@axe-core/playwright";

const event = (
  id: string,
  overrides: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id,
  title: "Team briefing",
  startAt: "2027-01-08T09:00:00+01:00",
  endAt: "2027-01-08T10:00:00+01:00",
  timeZone: "Europe/Paris",
  city: "Paris",
  allDay: false,
  streamIds: ["staff"],
  location: "Hotel meeting room",
  meetingPoint: "Lobby",
  owner: "Operations",
  audience: "All staff",
  status: "Confirmed",
  ...overrides,
});
const events = [
  event("briefing", {
    title: "Team briefing with full operational information",
    status: "Changed",
  }),
  event("all-day", { title: "Credential collection", allDay: true }),
  event("early", {
    title: "Early transfer",
    startAt: "2027-01-08T02:30:00+01:00",
    endAt: "2027-01-08T03:00:00+01:00",
    status: "Tentative",
    streamIds: ["travel"],
  }),
  event("late", {
    title: "Late arrival",
    startAt: "2027-01-08T23:50:00+01:00",
    endAt: "2027-01-08T23:59:00+01:00",
    status: "Canceled",
  }),
  event("adjacent-a", {
    title: "Quick check one",
    startAt: "2027-01-08T14:00:00+01:00",
    endAt: "2027-01-08T14:10:00+01:00",
  }),
  event("adjacent-b", {
    title: "Quick check two",
    startAt: "2027-01-08T14:10:00+01:00",
    endAt: "2027-01-08T14:20:00+01:00",
  }),
];
test.beforeEach(async ({ page }) => {
  await page.route("**/api/calendar?action=state", (route) =>
    route.fulfill({
      json: {
        revision: 1,
        role: "Viewer",
        updatedAt: "2026-12-18T00:00:00Z",
        data: { events, streams: defaultStreams, emergencySections: [] },
      },
    }),
  );
});

test("phone agenda keeps filters while opening events and resets its default date on reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByLabel("Calendar view", { exact: true })).toHaveValue(
    "today",
  );
  await page.getByLabel("Date", { exact: true }).fill("2027-01-08");
  await expect(page.locator(".agenda-event")).toHaveCount(6);
  await expect(
    page.locator(".agenda-event").filter({ hasText: "Early transfer" }),
  ).toContainText("Tentative");
  await expect(page.locator(".trip-clocks")).toContainText("Manchester");
  const manchester = page.getByRole("checkbox", {
    name: "Also show Manchester",
  });
  await manchester.check();
  await expect(
    page.locator(".agenda-event").filter({ hasText: "Early transfer" }),
  ).toContainText("1:30 AM GMT");
  await page
    .getByRole("checkbox", { name: "Also show CT", exact: true })
    .check();
  await expect(
    page.locator(".agenda-event").filter({ hasText: "Early transfer" }),
  ).toContainText("7:30 PM CT · Thu, Jan 7");
  await page
    .getByRole("button", { name: "Filters", exact: true })
    .first()
    .click();
  await page
    .locator(".mobile-filters")
    .getByRole("button", { name: "Staff Operations", exact: true })
    .click();
  await expect(page.getByLabel("Active filters")).toContainText(
    "Staff Operations",
  );
  await page.getByRole("searchbox").fill("Team briefing");
  await expect(page.locator(".agenda-event")).toHaveCount(1);
  await expect(page.locator(".calendar-summary")).toContainText(
    "1 event matching filters",
  );
  await page.locator(".agenda-event").click();
  await expect(page.getByRole("dialog")).toContainText("Changed");
  await expect(page.getByRole("dialog")).toContainText("8:00 AM GMT");
  await page.getByRole("button", { name: "Close event", exact: true }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("Team briefing");
  await page.reload();
  await expect(manchester).toBeChecked();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "2027-01-10",
  );
  await page.getByLabel("Date", { exact: true }).fill("2027-01-08");
  await expect(page.getByRole("searchbox")).toHaveValue("Team briefing");
  await expect(
    page.getByRole("checkbox", { name: "Also show CT", exact: true }),
  ).toBeChecked();
  await expect(page.getByLabel("Active filters")).toContainText(
    "Staff Operations",
  );
  await page
    .getByRole("button", {
      name: "Remove search filter Team briefing",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", {
      name: "Remove Staff Operations filter",
      exact: true,
    })
    .click();
  await expect(page.locator(".agenda-event")).toHaveCount(6);
});

test("readable views fit the page, show all-day events, and separate short adjacent events", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Date", { exact: true }).fill("2027-01-08");
  await page.keyboard.press("Escape");
  for (const width of [320, 375, 402, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const view of ["today", "upcoming", "week", "month"]) {
      await page
        .getByLabel("Calendar view", { exact: true })
        .selectOption(view);
      if (view === "week" || view === "today" || view === "upcoming")
        await page.getByLabel("Date", { exact: true }).fill("2027-01-08");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const controls = page.locator(
        ".toolbar-options input, .toolbar-options select",
      );
      expect(
        await controls.evaluateAll((elements) => {
          const boxes = elements.map((element) =>
            element.getBoundingClientRect(),
          );
          return boxes.every((a, i) =>
            boxes
              .slice(i + 1)
              .every(
                (b) =>
                  a.right + 7 <= b.left ||
                  b.right + 7 <= a.left ||
                  a.bottom + 7 <= b.top ||
                  b.bottom + 7 <= a.top,
              ),
          );
        }),
      ).toBe(true);
      if (view === "month" && width <= 900) {
        await expect(page.locator(".month-overview button")).toHaveCount(31);
        expect(
          await page
            .locator(".month-scroll")
            .evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
      }
      const scope = page.locator(
        view === "today"
          ? ".agenda-list"
          : view === "week"
            ? ".week-grid"
            : view === "month"
              ? ".month-grid"
              : ".upcoming-columns",
      );
      await expect(
        scope.getByRole("button").filter({ hasText: "Credential collection" }),
      ).toBeAttached();
      if (view === "week") {
        await page
          .getByLabel("Calendar spacing", { exact: true })
          .selectOption("compact");
        await page
          .getByLabel("Calendar spacing", { exact: true })
          .selectOption("comfortable");
        const positions = await page
          .locator(".week-event")
          .evaluateAll((elements) =>
            elements.map((element) => {
              const rect = element.getBoundingClientRect();
              return {
                name: element.textContent,
                x: rect.x,
                y: rect.y,
                right: rect.right,
                bottom: rect.bottom,
              };
            }),
          );
        const first = positions.find((item) =>
          item.name?.includes("Quick check one"),
        )!;
        const second = positions.find((item) =>
          item.name?.includes("Quick check two"),
        )!;
        expect(
          first.right <= second.x ||
            second.right <= first.x ||
            first.bottom <= second.y ||
            second.bottom <= first.y,
        ).toBe(true);
        const late = page
          .locator(".week-event")
          .filter({ hasText: "Late arrival" });
        const isInside = await late.evaluate(
          (element) =>
            element.getBoundingClientRect().bottom <=
            element.parentElement!.getBoundingClientRect().bottom + 1,
        );
        expect(isInside).toBe(true);
        const grid = page.locator(".week-scroll");
        await grid.evaluate((element) => {
          element.scrollTop = 400;
        });
        const sticky = await page
          .locator(".week-day > header")
          .first()
          .evaluate((element) => ({
            top: element.getBoundingClientRect().top,
            gridTop: element.closest(".week-scroll")!.getBoundingClientRect()
              .top,
          }));
        expect(Math.abs(sticky.top - sticky.gridTop)).toBeLessThan(3);
        await grid.evaluate((element) => {
          element.scrollTop = 0;
        });
      }
      await page.screenshot({
        path: `.local/screenshots/usability-${view}-${width}.png`,
        fullPage: true,
      });
    }
  }
});

test("Home Screen guide and icon metadata are available", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Save to Home Screen", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Keep the calendar close" });
  await expect(dialog).toContainText("Add to Home Screen");
  await expect(
    dialog.getByRole("img", { name: "Les Spurs primary logo" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Got it", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/apple-touch-icon.png",
  );
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.name).toBe("GG Calendar");
  expect(manifest.short_name).toBe("GG Calendar");
  await expect(
    page.locator('meta[name="apple-mobile-web-app-title"]'),
  ).toHaveAttribute("content", "GG Calendar");
  for (const path of [
    "/apple-touch-icon.png",
    ...manifest.icons.map((icon: { src: string }) => icon.src),
  ]) {
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toContain("image/png");
  }
});

test("calendar views and install guide meet automated contrast and accessibility checks", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Date", { exact: true }).fill("2027-01-08");
  for (const view of ["today", "upcoming", "week", "month", "install"]) {
    if (view === "install")
      await page
        .getByRole("button", { name: "Save to Home Screen", exact: true })
        .click();
    else {
      await page
        .getByLabel("Calendar view", { exact: true })
        .selectOption(view);
      if (view === "week" || view === "today" || view === "upcoming")
        await page.getByLabel("Date", { exact: true }).fill("2027-01-08");
    }
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    const violations = results.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => node.target),
    }));
    expect(violations).toEqual([]);
  }
});

test("Week opens January 10 and keeps Sunday–Saturday boundaries through navigation", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Date", { exact: true }).fill("2027-01-25");
  await page.getByLabel("Calendar view", { exact: true }).selectOption("week");
  await expect(
    page.getByRole("heading", { name: "Jan 10–16", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "2027-01-10",
  );
  await expect(page.locator(".week-day > header span")).toHaveText([
    "Sun",
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
  ]);
  await page.getByRole("button", { name: "Next week", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Jan 17–23", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Jan 10–16", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Jan 3–9", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".calendar-summary")).toContainText("6 events");
  await page
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Dec 27–Jan 2", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Previous week", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Open 2026-12-27 agenda", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Date", { exact: true }).fill("2027-01-31");
  await expect(
    page.getByRole("heading", { name: "Jan 31–Feb 6", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next week", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Open 2027-02-01 agenda", exact: true }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Jan 10–16", exact: true }),
  ).toBeVisible();
});

test("Agenda defaults to January 10 before the trip and follows the current Paris day", async ({
  page,
}) => {
  for (const [instant, expected] of [
    ["2026-12-18T18:00:00Z", "2027-01-10"],
    ["2027-01-09T12:00:00Z", "2027-01-10"],
    ["2027-01-09T23:05:00Z", "2027-01-10"],
    ["2027-01-15T12:00:00Z", "2027-01-15"],
  ]) {
    await page.clock.setFixedTime(new Date(instant));
    await page.goto("/");
    await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
      expected,
    );
    await page
      .getByLabel("Calendar view", { exact: true })
      .selectOption("month");
    await page.getByLabel("Date", { exact: true }).fill("2027-01-25");
    await page
      .getByLabel("Calendar view", { exact: true })
      .selectOption("today");
    await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
      expected,
    );
    await page.getByLabel("Date", { exact: true }).fill("2027-01-24");
    await page
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "Agenda", exact: true })
      .click();
    await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
      expected,
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByLabel("Date", { exact: true }).fill("2027-01-24");
    await page.getByRole("button", { name: "Agenda", exact: true }).click();
    await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
      expected,
    );
    await page.setViewportSize({ width: 375, height: 812 });
  }
  await page.getByLabel("Calendar view", { exact: true }).selectOption("month");
  await page
    .getByRole("button", { name: "Open 2027-01-21 agenda", exact: true })
    .click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "2027-01-21",
  );
});

test("Calendar opens Week on phones and defaults to Week on desktop", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Date", { exact: true }).fill("2027-01-24");
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Calendar", exact: true })
    .click();
  await expect(page.getByLabel("Calendar view", { exact: true })).toHaveValue(
    "week",
  );
  await expect(
    page.getByRole("heading", { name: "Jan 10–16", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByLabel("Calendar view", { exact: true })).toHaveValue(
    "week",
  );
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "2027-01-10",
  );
  await page.getByLabel("Calendar view", { exact: true }).selectOption("month");
  await expect(
    page.getByRole("heading", { name: "January 2027", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Calendar view", { exact: true })).toHaveValue(
    "week",
  );
  await expect(
    page.getByRole("heading", { name: "Jan 10–16", exact: true }),
  ).toBeVisible();
});

test("opening backgrounds rotate, respect reduced motion and leave the agenda usable", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".launch")).toBeVisible();
  await page.screenshot({
    path: ".local/screenshots/intro.png",
    animations: "allow",
  });
  await expect(page.locator(".launch")).toHaveCount(0);
  await page.getByLabel("Date", { exact: true }).fill("2027-01-07");
  await page.getByRole("button", { name: /Next events/ }).click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "2027-01-08",
  );
  await page.reload();
  await expect(page.locator(".trip-clocks")).toBeVisible();
  await expect(page.locator(".launch")).toHaveCount(0);
  const shell = page.locator(".app-shell");
  const current = await shell.getAttribute("data-background");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(shell).not.toHaveAttribute("data-background", current!);
  await expect(page.locator(".launch")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.locator(".brand-header")).toBeInViewport({ ratio: 0.99 });
});

test("all three clocks and optional Manchester time fit phone and desktop layouts", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Calendar view", { exact: true }).selectOption("week");
  await page.getByLabel("Also show Manchester").check();
  for (const width of [320, 375, 402, 901, 1200, 1440, 1600, 1920]) {
    await page.setViewportSize({ width, height: 874 });
    await expect(page.locator(".trip-clocks b")).toHaveCount(3);
    await expect(page.getByLabel("Also show Manchester")).toBeInViewport();
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: `.local/uk-${width}.png`,
      clip: { x: 0, y: 0, width, height: width < 900 ? 450 : 300 },
    });
  }
});

test("Upcoming follows Paris midnight, preserves preferences and pages five days at a time", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2027-01-13T22:59:00Z"));
  await page.goto("/");
  const view = page.getByLabel("Calendar view", { exact: true });
  await view.selectOption({ label: "Upcoming" });
  const days = page.locator(".upcoming-columns article");
  await expect(days).toHaveCount(5);
  await expect(days.first()).toHaveAttribute("aria-current", "date");
  await expect(days.first()).toContainText("Today, Jan 13");
  await expect(days.last()).toContainText("Sun, Jan 17");
  await page.getByRole("button", { name: "Next 5 days" }).click();
  await expect(days.first()).toContainText("Mon, Jan 18");
  await page.getByRole("button", { name: "Previous 5 days" }).click();
  await page.clock.setFixedTime(new Date("2027-01-13T23:01:00Z"));
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(days.first()).toContainText("Today, Jan 14");
  await page.getByLabel("Also show Manchester").check();
  await page.getByLabel("Date", { exact: true }).fill("2027-01-08");
  await expect(days.first()).toContainText("8:00 AM GMT");
  await days
    .first()
    .locator(".compact-event")
    .nth(2)
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  const header = (await page.locator(".brand-header").boundingBox())!;
  const day = (await days.first().locator("h2").boundingBox())!;
  expect(Math.abs(day.y - header.y - header.height)).toBeLessThan(2);
  await page.evaluate(() =>
    localStorage.setItem(
      "les-spurs-calendar-preferences-v1",
      JSON.stringify({
        view: "three-day",
        selectedDate: "2027-01-08",
        showManchester: true,
      }),
    ),
  );
  await page.reload();
  await expect(view).toHaveValue("upcoming");
  await expect(days.first()).toContainText("Today, Jan 14");
  await expect(page.getByLabel("Also show Manchester")).toBeChecked();
});
