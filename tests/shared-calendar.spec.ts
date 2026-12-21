import { test, expect } from "@playwright/test";
test("public readers and signed-in admin share durable events", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Sunday, Jan 10", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add event", exact: true }),
  ).toHaveCount(0);
  const viewer = await browser.newContext();
  const publicPage = await viewer.newPage();
  await publicPage.goto("/");
  await page
    .getByRole("button", { name: "Admin sign-in", exact: true })
    .click();
  await page.getByLabel("Username", { exact: true }).fill("browser-test-admin");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-only-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Add event", exact: true }).click();
  for (const width of [320, 375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const dialog = page.getByRole("dialog", { name: "Event editor" });
    const layout = await dialog.evaluate((element) => {
      const panel = element.querySelector(".event-sheet")!;
      const rect = panel.getBoundingClientRect();
      const form = panel.querySelector("form")!;
      const formRect = form.getBoundingClientRect();
      const style = getComputedStyle(form);
      const overflow = [
        ...form.querySelectorAll("input, select, textarea, fieldset, button"),
      ]
        .filter((node) => {
          const bounds = node.getBoundingClientRect();
          return (
            bounds.left < formRect.left + parseFloat(style.paddingLeft) - 1 ||
            bounds.right > formRect.right - parseFloat(style.paddingRight) + 1
          );
        })
        .map((node) => node.tagName);
      return {
        left: rect.left,
        right: rect.right,
        width: innerWidth,
        overflow,
        scrollWidth: panel.scrollWidth,
        clientWidth: panel.clientWidth,
      };
    });
    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.right).toBeLessThanOrEqual(layout.width);
    expect(layout.overflow).toEqual([]);
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
    await page
      .getByRole("button", { name: "Save event", exact: true })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `.local/screenshots/event-editor-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("checkbox", { name: "Leadership/Ownership" }).check();
  const starts = page.getByLabel("Starts", { exact: true });
  const ends = page.getByLabel("Ends", { exact: true });
  await starts.fill("2027-01-14T00:30");
  await expect(ends).toHaveValue("2027-01-14T10:00");
  await ends.fill("2027-01-15T10:25");
  await starts.fill("2027-01-14T22:00");
  await expect(ends).toHaveValue("2027-01-15T10:25");
  await starts.fill("2027-01-10T09:00");
  await expect(ends).toHaveValue("2027-01-10T10:25");
  await page.getByRole("button", { name: "Save event", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Title: Enter an event title",
  );
  const teamNotesLabel = "Game Presentation Transportation and Staffing notes";
  const teamNotes = "Separate hotel pickup at 8:30 AM.\nStaff call: 8:15 AM.";
  for (const [label, value] of [
    ["Title", "Shared browser verification"],
    ["Transportation notes", "Main staff coaches depart at 8 AM."],
    [teamNotesLabel, teamNotes],
  ])
    await page
      .getByRole("dialog")
      .getByLabel(label, { exact: true })
      .fill(value);
  await page.getByRole("button", { name: "Save event", exact: true }).click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("heading", { name: "Shared browser verification" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close event", exact: true }).click();
  await publicPage.reload();
  await publicPage
    .getByRole("button", { name: "Filters", exact: true })
    .first()
    .click();
  await publicPage
    .locator(".mobile-filters")
    .getByRole("button", { name: "Leadership/Ownership" })
    .click();
  await expect(publicPage.getByLabel("Active filters")).toContainText(
    "Leadership/Ownership",
  );
  await expect(
    publicPage.getByRole("button", { name: /Shared browser verification/ }),
  ).toBeVisible();
  await expect(
    publicPage.getByRole("button", { name: "Add event", exact: true }),
  ).toHaveCount(0);
  await publicPage
    .getByRole("button", { name: /Shared browser verification/ })
    .click();
  await expect(
    publicPage.getByRole("button", { name: "Edit event", exact: true }),
  ).toHaveCount(0);
  await expect(publicPage.getByRole("dialog")).toContainText(teamNotesLabel);
  await expect(publicPage.getByRole("dialog")).toContainText(teamNotes);
  await expect(publicPage.locator(".event-logistics-note")).toHaveCSS(
    "white-space", "pre-wrap",
  );
  await publicPage
    .getByRole("button", { name: "Close event", exact: true })
    .click();
  const publicSearch = publicPage.getByRole("searchbox", {
    name: "Search events, owners, locations",
  });
  await publicSearch.fill("Separate hotel pickup");
  await expect(
    publicPage.getByRole("button", { name: /Shared browser verification/ }),
  ).toBeVisible();
  await publicSearch.fill("");
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page
    .getByRole("button", { name: /Shared browser verification/ })
    .click();
  await page.getByRole("button", { name: "Edit event", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: teamNotesLabel, exact: true }),
  ).toHaveValue(teamNotes);
  await page
    .getByRole("dialog")
    .getByLabel("Title", { exact: true })
    .fill("Updated shared event");
  await page.getByRole("button", { name: "Save event", exact: true }).click();
  await page.getByRole("button", { name: "Close event", exact: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("button", { name: "Add event", exact: true }),
  ).toHaveCount(0);
  await publicPage.reload();
  await expect(
    publicPage.getByRole("button", { name: /Updated shared event/ }),
  ).toBeVisible();
  await viewer.close();
});
test("readable layouts and navigation confined to January 2027", async ({
  page,
}) => {
  for (const width of [320, 360, 375, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Admin sign-in", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `.local/screenshots/shared-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByLabel("Calendar view", { exact: true }).selectOption("today");
  await expect(
    page.getByRole("heading", { name: "Sunday, Jan 10", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Date", { exact: true })).toHaveAttribute(
    "min",
    "2027-01-01",
  );
  await expect(page.getByLabel("Date", { exact: true })).toHaveAttribute(
    "max",
    "2027-01-31",
  );
  await page.getByLabel("Date", { exact: true }).fill("2027-01-01");
  await expect(
    page.getByRole("button", { name: "Previous day", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Date", { exact: true }).fill("2027-02-01");
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "2027-01-31",
  );
  await expect(
    page.getByRole("button", { name: "Next day", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Calendar view", { exact: true }).selectOption("month");
  await expect(
    page.getByRole("heading", { name: "January 2027", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Calendar view", { exact: true }).selectOption("week");
  await expect(page.getByRole("heading", { name: "Jan 10–16" })).toBeVisible();
  await page.getByLabel("Calendar view", { exact: true }).selectOption("month");
  await expect(
    page.getByRole("heading", { name: "January 2027", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "2027-01-10",
  );
});

test("only admins can start a draft by double-clicking an open Week slot", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await expect(page.locator(".week-day-canvas")).toHaveCount(7);
  await expect(page.locator(".open-slot")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Admin sign-in", exact: true })
    .click();
  await page.getByLabel("Username", { exact: true }).fill("browser-test-admin");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-only-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  const day = page.locator(".week-day").nth(2);
  const target = day.getByTitle(
    "Double-click to add an event at 11:15 AM Paris time",
    { exact: true },
  );
  const editor = page.getByRole("dialog", { name: "Event editor" });
  for (const density of ["comfortable", "compact"]) {
    await page.getByLabel("Calendar spacing").selectOption(density);
    await target.click();
    await expect(editor).toHaveCount(0);
    await target.dblclick();
    await expect(editor.getByLabel("Starts", { exact: true })).toHaveValue(
      "2027-01-12T11:15",
    );
    await expect(editor.getByLabel("Ends", { exact: true })).toHaveValue(
      "2027-01-12T12:15",
    );
    await editor.getByLabel("Close event").click();
  }
});
