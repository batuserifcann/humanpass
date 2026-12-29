import { expect, test, type Page } from "@playwright/test";

function liveRegion(page: Page) {
  return page.locator("p[aria-live='polite']");
}

test.beforeEach(async ({ page }) => {
  await page.route("**/*", async (route) => {
    const { hostname } = new URL(route.request().url());
    if (hostname === "127.0.0.1" || hostname === "localhost") {
      await route.continue();
    } else {
      await route.abort();
    }
  });
});

test("supports keyboard order, live region, reset, and disabled states", async ({ page }) => {
  await page.goto("/check-v2");

  const box = page.getByRole("button", { name: "Box", exact: true });
  const table = page.getByRole("button", { name: "Table", exact: true });
  const mirror = page.getByRole("button", { name: "Mirror", exact: true });
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  const submit = page.getByRole("button", { name: "Verify", exact: true });
  const live = liveRegion(page);

  await expect(submit).toBeDisabled();
  await expect(reset).toBeEnabled();
  await expect(box).toHaveAttribute("aria-pressed", "false");
  await expect(live).toHaveText("No selection made yet. Attempts remaining: 3");

  await box.focus();
  await expect(box).toBeFocused();
  await page.keyboard.press("Space");
  await expect(box).toHaveAttribute("aria-pressed", "true");
  await expect(live).toHaveText("Selection order: 1. Box. Attempts remaining: 3");
  await expect(submit).toBeDisabled();

  await mirror.focus();
  await page.keyboard.press("Enter");
  await expect(mirror).toHaveAttribute("aria-pressed", "true");
  await expect(live).toHaveText("Selection order: 1. Box, 2. Mirror. Attempts remaining: 3");
  await expect(submit).toBeDisabled();

  await box.focus();
  await page.keyboard.press("Enter");
  await expect(box).toHaveAttribute("aria-pressed", "false");
  await expect(live).toHaveText("Selection order: 1. Mirror. Attempts remaining: 3");

  await table.focus();
  await page.keyboard.press("Space");
  await expect(live).toHaveText("Selection order: 1. Mirror, 2. Table. Attempts remaining: 3");
  await expect(submit).toBeDisabled();

  await box.focus();
  await page.keyboard.press("Enter");
  await expect(live).toHaveText("Selection order: 1. Mirror, 2. Table, 3. Box. Attempts remaining: 3");
  await expect(submit).toBeEnabled();

  await reset.click();
  await expect(box).toHaveAttribute("aria-pressed", "false");
  await expect(table).toHaveAttribute("aria-pressed", "false");
  await expect(mirror).toHaveAttribute("aria-pressed", "false");
  await expect(live).toHaveText("No selection made yet. Attempts remaining: 3");
  await expect(submit).toBeDisabled();
});

test("shows focused alert on error, keeps remaining on alternative, and succeeds", async ({ page }) => {
  await page.goto("/check-v2");

  const box = page.getByRole("button", { name: "Box", exact: true });
  const table = page.getByRole("button", { name: "Table", exact: true });
  const mirror = page.getByRole("button", { name: "Mirror", exact: true });
  const submit = page.getByRole("button", { name: "Verify", exact: true });
  const live = liveRegion(page);

  await box.click();
  await table.click();
  await mirror.click();
  await expect(submit).toBeEnabled();

  await submit.focus();
  await page.keyboard.press("Enter");

  const alert = page.locator("form").getByRole("alert");
  await expect(alert).toHaveText("Try again");
  await expect(alert).toBeFocused();
  await expect(live).toContainText("Attempts remaining: 2");
  await expect(submit).toBeDisabled();

  await page.getByRole("button", { name: "Accessible option", exact: true }).click();

  await expect(page.getByRole("group", { name: "Select", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Order", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reset", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Accessible option", exact: true })).toHaveCount(0);
  await expect(page.locator("form").getByRole("alert")).toHaveCount(0);
  await expect(live).toHaveText("No selection made yet. Attempts remaining: 2");
  await expect(submit).toBeDisabled();

  await table.focus();
  await page.keyboard.press("Space");
  await expect(table).toHaveAttribute("aria-pressed", "true");
  await expect(live).toHaveText("Selection order: 1. Table. Attempts remaining: 2");
  await expect(submit).toBeEnabled();

  await box.click();
  await expect(box).toHaveAttribute("aria-pressed", "true");
  await expect(table).toHaveAttribute("aria-pressed", "false");
  await expect(live).toHaveText("Selection order: 1. Box. Attempts remaining: 2");
  await expect(submit).toBeEnabled();

  await submit.click();
  await expect(page.getByRole("status")).toHaveText("Verification succeeded");
  await expect(submit).toHaveCount(0);
});

test("exposes accessible labels and states and handles cancel", async ({ page }) => {
  await page.goto("/check-v2");

  const group = page.getByRole("group", { name: "Order", exact: true });
  const box = page.getByRole("button", { name: "Box", exact: true });
  const live = liveRegion(page);

  await expect(group).toBeVisible();
  await expect(group).toContainText("Order");
  await expect(box).toBeEnabled();
  await expect(box).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Table", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Mirror", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Reset", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Verify", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Accessible option", exact: true })).toBeEnabled();
  await expect(live).toHaveAttribute("aria-live", "polite");
  await expect(live).toHaveAttribute("aria-atomic", "true");

  await box.click();
  await expect(box).toHaveAttribute("aria-pressed", "true");

  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  await expect(cancel).toBeEnabled();
  await cancel.click();
  await expect(page.getByRole("status")).toHaveText("Cancelled");
  await expect(cancel).toHaveCount(0);
  await expect(page.getByRole("group")).toHaveCount(0);
});
