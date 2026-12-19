import { test, expect } from "@playwright/test";
test("staff inbox, administrator broadcast, briefing and linked reminders", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Admin sign-in", exact: true })
    .click();
  await page.getByLabel("Username", { exact: true }).fill("browser-test-admin");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-only-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.locator(".notice-bell").click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await panel.getByText("Compose", { exact: true }).click();
  await panel.getByText("Daily briefing", { exact: true }).click();
  await panel.getByLabel("Message").fill("Morning briefing test");
  await expect(panel.locator("input[type=datetime-local]")).toHaveValue(
    /T07:00$/,
  );
  await panel.screenshot({ path: ".local/screenshots/briefing.png" });
  page.on("dialog", (d) => d.accept());
  await panel.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(
    panel
      .locator("article")
      .getByText("Morning briefing test", { exact: true }),
  ).toBeVisible();
  await panel.getByText("Cancel notification", { exact: true }).click();
  await expect(panel.getByText("Morning briefing test")).toHaveCount(0);
  await panel.getByText("Compose", { exact: true }).click();
  await panel.getByLabel("Title").fill("Transportation");
  await panel.getByLabel("Message").fill("Test departure update");
  await panel.getByRole("button", { name: "Send now", exact: true }).click();
  await expect(panel.getByText("Sent history")).toBeVisible();
  const viewer = await browser.newPage({
    viewport: { width: 320, height: 800 },
  });
  await viewer.goto("/");
  await viewer.locator(".notice-bell").click();
  await expect(viewer.getByText("Test departure update")).toBeVisible();
  await expect(viewer.getByText("Compose", { exact: true })).toHaveCount(0);
  await viewer.close();
  await panel.getByLabel("Close notifications").click();
  await page.getByLabel("Add event", { exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Event editor" });
  await editor
    .getByLabel("Title", { exact: true })
    .fill("Notification test meeting");
  await editor.getByLabel("Notify everyone on save").check();
  await editor.getByLabel("Update message").fill("Linked notification test");
  await editor.getByRole("button", { name: "Save event" }).click();
  await expect(
    page.getByRole("dialog", { name: "Event details" }),
  ).toBeVisible();
  await page.getByLabel("Close event", { exact: true }).click();
  await page.locator(".notice-bell").click();
  await panel
    .locator("article")
    .filter({ hasText: "Linked notification test" })
    .getByText("View event")
    .click();
  await expect(
    page.getByRole("dialog", { name: "Event details" }),
  ).toBeVisible();
});
