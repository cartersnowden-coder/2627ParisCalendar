import { test, expect } from "@playwright/test";

test("Emergency shows both cities and correct dial links without calling", async ({
  page,
}) => {
  await page.goto("/");
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.getByRole("button", { name: "Emergency", exact: true }).click();
    const numbers = page.getByRole("region", {
      name: "Emergency phone numbers",
    });
    for (const [name, phone] of [
      ["Call Paris at", "112"],
      ["Call Manchester at", "999"],
      ["Spurs Security · Mindy Corr", "+12105294510"],
    ]) {
      const link = numbers.getByRole("link", { name: new RegExp(name) });
      await expect(link).toHaveAttribute("href", "tel:" + phone);
      await expect(link).toBeInViewport();
    }
    for (const [city, phones] of [
      ["Paris", ["17", "18", "15", "+33143122222"]],
      ["Manchester", ["112", "+442074999000"]],
    ] as const) {
      const group = numbers.getByRole("article", {
        name: city + " emergency numbers",
      });
      const links = group.getByRole("link");
      await expect(links).toHaveCount(phones.length);
      for (const [index, phone] of phones.entries()) {
        await expect(links.nth(index)).toHaveAttribute("href", "tel:" + phone);
        await expect(links.nth(index)).toBeVisible();
      }
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `.local/emergency-${width}.png` });
    const emergency = page.locator(".emergency-page");
    await expect(emergency.getByRole("link")).toHaveCount(9);
    await expect(emergency.getByRole("button")).toHaveCount(1);
    await expect(emergency).not.toContainText(
      /Pending NBA|Trip guidance|Draft|Preview as Viewer/i,
    );
    await expect(numbers.getByText("U.S. Embassy London")).toBeVisible();
    await page.getByRole("button", { name: "Return to calendar" }).click();
  }
});
