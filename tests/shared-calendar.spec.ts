import { test, expect } from "@playwright/test";
test("public readers and signed-in admin share durable events", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "No events scheduled" }),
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
  await page.getByRole("button", { name: "Save event", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  for (const [label, value] of [
    ["Title", "Shared browser verification"],
    ["Location", "Operations room"],
    ["Meeting point", "Reception"],
    ["Owner", "Operations"],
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
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page
    .getByRole("button", { name: /Shared browser verification/ })
    .click();
  await page.getByRole("button", { name: "Edit event", exact: true }).click();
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
test("readable layouts across required widths and real month navigation", async ({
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
  await page.getByLabel("Date", { exact: true }).fill("2027-02-01");
  await page
    .getByRole("navigation", { name: "Calendar view" })
    .getByRole("button", { name: "Month", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "February 2027", exact: true }),
  ).toBeVisible();
});
