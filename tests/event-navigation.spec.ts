import { test, expect } from "@playwright/test";
import { defaultStreams } from "../src/defaults";

test.use({ hasTouch: true, isMobile: true });

test("phone event details always provide a reachable way back to the calendar", async ({
  page,
  browserName,
}) => {
  const event = {
    id: "mobile-details",
    title: "Mobile event with long notes",
    startAt: "2027-01-13T10:00:00+01:00",
    endAt: "2027-01-13T11:00:00+01:00",
    timeZone: "Europe/Paris",
    city: "Paris",
    allDay: false,
    streamIds: ["staff"],
    location: "Accor Arena",
    meetingPoint: "Lobby",
    owner: "Operations",
    audience: "All staff",
    status: "Confirmed",
    gamePresentationNotes: Array.from(
      { length: 80 },
      (_, i) => `Pickup ${i + 1}: meet the Game Presentation team in the hotel lobby.`,
    ).join("\n"),
    description: "End of event notes",
  };
  await page.route("**/api/calendar?action=state", (route) =>
    route.fulfill({
      json: {
        revision: 1,
        role: "Viewer",
        updatedAt: "2026-12-21T00:00:00Z",
        data: { events: [event], streams: defaultStreams, emergencySections: [] },
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel("Calendar view", { exact: true }).selectOption("today");
  await page.getByLabel("Date", { exact: true }).fill("2027-01-13");
  await page.getByRole("searchbox").fill("Mobile event");

  for (const [width, height, top, bottom, side] of [
    [320, 568, 20, 0, 0],
    [390, 664, 47, 34, 0],
    [430, 800, 59, 34, 0],
    [844, 390, 0, 21, 47],
  ]) {
    await page.setViewportSize({ width, height });
    // WebKit's headless viewport has no hardware notch. Reserve the same space
    // as an iPhone Home Screen app so both exits must remain inside that area.
    const insets = await page.addStyleTag({ content: `
      dialog.event-dialog {
        --event-safe-top: ${top}px;
        --event-safe-bottom: ${bottom}px;
        --event-safe-left: ${side}px;
        --event-safe-right: ${side}px;
      }
    ` });
    const opener = page.locator(".agenda-event");
    await opener.scrollIntoViewIfNeeded();
    await opener.tap();
    const dialog = page.getByRole("dialog", { name: "Event details" });
    const close = dialog.getByRole("button", { name: "Close event", exact: true });
    const back = dialog.getByRole("button", { name: "Back to calendar", exact: true });
    await expect(back).toBeVisible();
    await expect(close).toContainText("Close");
    const header = await close.boundingBox();
    const footer = await back.boundingBox();
    expect(header!.y).toBeGreaterThanOrEqual(top);
    expect(header!.x).toBeGreaterThanOrEqual(side);
    expect(header!.height).toBeGreaterThanOrEqual(44);
    expect(footer!.y + footer!.height).toBeLessThanOrEqual(height - bottom);
    expect(footer!.height).toBeGreaterThanOrEqual(44);
    await dialog.getByText("End of event notes", { exact: true }).scrollIntoViewIfNeeded();
    const scrolledHeader = await close.boundingBox();
    const scrolledFooter = await back.boundingBox();
    expect(scrolledHeader!.y).toBeCloseTo(header!.y, 0);
    expect(scrolledFooter!.y).toBeCloseTo(footer!.y, 0);
    expect(await dialog.evaluate((element) => element.scrollTop)).toBe(0);
    expect(await dialog.evaluate((element) => element.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `.local/screenshots/event-navigation-${browserName}-${width}.png` });
    await back.tap();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("searchbox")).toHaveValue("Mobile event");
    await expect(page.getByLabel("Date", { exact: true })).toHaveValue("2027-01-13");
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
    await opener.tap();
    await close.tap();
    await expect(dialog).toHaveCount(0);
    await insets.evaluate((element) => element.remove());
  }
});
