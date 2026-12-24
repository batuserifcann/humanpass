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

  const kutu = page.getByRole("button", { name: "Kutu", exact: true });
  const masa = page.getByRole("button", { name: "Masa", exact: true });
  const ayna = page.getByRole("button", { name: "Ayna", exact: true });
  const reset = page.getByRole("button", { name: "Sıfırla", exact: true });
  const submit = page.getByRole("button", { name: "Doğrula", exact: true });
  const live = liveRegion(page);

  await expect(submit).toBeDisabled();
  await expect(reset).toBeEnabled();
  await expect(kutu).toHaveAttribute("aria-pressed", "false");
  await expect(live).toHaveText("Henüz seçim yapılmadı. Kalan deneme: 3");

  await kutu.focus();
  await expect(kutu).toBeFocused();
  await page.keyboard.press("Space");
  await expect(kutu).toHaveAttribute("aria-pressed", "true");
  await expect(live).toHaveText("Seçim sırası: 1. Kutu. Kalan deneme: 3");
  await expect(submit).toBeDisabled();

  await ayna.focus();
  await page.keyboard.press("Enter");
  await expect(ayna).toHaveAttribute("aria-pressed", "true");
  await expect(live).toHaveText("Seçim sırası: 1. Kutu, 2. Ayna. Kalan deneme: 3");
  await expect(submit).toBeDisabled();

  await kutu.focus();
  await page.keyboard.press("Enter");
  await expect(kutu).toHaveAttribute("aria-pressed", "false");
  await expect(live).toHaveText("Seçim sırası: 1. Ayna. Kalan deneme: 3");

  await masa.focus();
  await page.keyboard.press("Space");
  await expect(live).toHaveText("Seçim sırası: 1. Ayna, 2. Masa. Kalan deneme: 3");
  await expect(submit).toBeDisabled();

  await kutu.focus();
  await page.keyboard.press("Enter");
  await expect(live).toHaveText("Seçim sırası: 1. Ayna, 2. Masa, 3. Kutu. Kalan deneme: 3");
  await expect(submit).toBeEnabled();

  await reset.click();
  await expect(kutu).toHaveAttribute("aria-pressed", "false");
  await expect(masa).toHaveAttribute("aria-pressed", "false");
  await expect(ayna).toHaveAttribute("aria-pressed", "false");
  await expect(live).toHaveText("Henüz seçim yapılmadı. Kalan deneme: 3");
  await expect(submit).toBeDisabled();
});

test("shows focused alert on error, keeps remaining on alternative, and succeeds", async ({ page }) => {
  await page.goto("/check-v2");

  const kutu = page.getByRole("button", { name: "Kutu", exact: true });
  const masa = page.getByRole("button", { name: "Masa", exact: true });
  const ayna = page.getByRole("button", { name: "Ayna", exact: true });
  const submit = page.getByRole("button", { name: "Doğrula", exact: true });
  const live = liveRegion(page);

  await kutu.click();
  await masa.click();
  await ayna.click();
  await expect(submit).toBeEnabled();

  await submit.focus();
  await page.keyboard.press("Enter");

  const alert = page.locator("form").getByRole("alert");
  await expect(alert).toHaveText("Tekrar dene");
  await expect(alert).toBeFocused();
  await expect(live).toContainText("Kalan deneme: 2");
  await expect(submit).toBeDisabled();

  await page.getByRole("button", { name: "Erişilebilir seçenek", exact: true }).click();

  await expect(page.getByRole("group", { name: "Seç", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Sırala", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sıfırla", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Erişilebilir seçenek", exact: true })).toHaveCount(0);
  await expect(page.locator("form").getByRole("alert")).toHaveCount(0);
  await expect(live).toHaveText("Henüz seçim yapılmadı. Kalan deneme: 2");
  await expect(submit).toBeDisabled();

  await masa.focus();
  await page.keyboard.press("Space");
  await expect(masa).toHaveAttribute("aria-pressed", "true");
  await expect(live).toHaveText("Seçim sırası: 1. Masa. Kalan deneme: 2");
  await expect(submit).toBeEnabled();

  await kutu.click();
  await expect(kutu).toHaveAttribute("aria-pressed", "true");
  await expect(masa).toHaveAttribute("aria-pressed", "false");
  await expect(live).toHaveText("Seçim sırası: 1. Kutu. Kalan deneme: 2");
  await expect(submit).toBeEnabled();

  await submit.click();
  await expect(page.getByRole("status")).toHaveText("Doğrulama başarılı");
  await expect(submit).toHaveCount(0);
});

test("exposes accessible labels and states and handles cancel", async ({ page }) => {
  await page.goto("/check-v2");

  const group = page.getByRole("group", { name: "Sırala", exact: true });
  const kutu = page.getByRole("button", { name: "Kutu", exact: true });
  const live = liveRegion(page);

  await expect(group).toBeVisible();
  await expect(group).toContainText("Sırala");
  await expect(kutu).toBeEnabled();
  await expect(kutu).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Masa", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Ayna", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Sıfırla", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Doğrula", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Erişilebilir seçenek", exact: true })).toBeEnabled();
  await expect(live).toHaveAttribute("aria-live", "polite");
  await expect(live).toHaveAttribute("aria-atomic", "true");

  await kutu.click();
  await expect(kutu).toHaveAttribute("aria-pressed", "true");

  const cancel = page.getByRole("button", { name: "İptal", exact: true });
  await expect(cancel).toBeEnabled();
  await cancel.click();
  await expect(page.getByRole("status")).toHaveText("İptal edildi");
  await expect(cancel).toHaveCount(0);
  await expect(page.getByRole("group")).toHaveCount(0);
});
