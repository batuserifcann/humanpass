import { expect, test } from "@playwright/test";

for (const path of ["/", "/demo", "/verify", "/vote", "/rewards", "/status", "/activity", "/humans", "/simulator", "/developers", "/health"]) {
  test(`opens ${path} without blockchain credentials`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
    if (["/verify", "/vote", "/rewards"].includes(path)) {
      await expect(page.getByRole("main").getByRole("alert")).toContainText("Blockchain doğrulaması yapılandırılmamış");
    }
    expect(errors).toEqual([]);
  });
}

test("app health stays ready while blockchain is unavailable", async ({ page, request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  const health = await response.json();
  expect(health).toMatchObject({ ok: true, app: { ready: true }, blockchain: { ready: false } });
  expect(health.blockchain.issues).toContain("CONTRACT_NOT_CONFIGURED");
  expect(health.blockchain.issues).toContain("VERIFIER_NOT_CONFIGURED");
  await page.goto("/health");
  await expect(page.getByText("Çalışıyor", { exact: true })).toBeVisible();
  await expect(page.getByText("Blockchain doğrulaması kullanılamıyor", { exact: true })).toBeVisible();
});

test("blockchain APIs fail explicitly without producing a proof", async ({ request }) => {
  const address = "0x1111111111111111111111111111111111111111";
  const status = await request.get(`/api/proof/status?address=${address}`);
  expect(status.status()).toBe(503);
  expect(await status.json()).toEqual({ error: "CONTRACT_NOT_CONFIGURED" });
  const reward = await request.post("/api/reward/claim", { data: { address } });
  expect(reward.status()).toBe(503);
  expect(await reward.json()).toMatchObject({ ok: false, error: "CONTRACT_NOT_CONFIGURED" });
  const start = await request.post("/api/challenge/start", { data: { address, chainId: 10143, type: "camera_liveness" } });
  expect(start.status()).toBe(200);
  const challenge = await start.json();
  const verify = await request.post("/api/challenge/verify", { data: {
    address, chainId: 10143, challengeId: challenge.challengeId, nonce: challenge.nonce, signature: "0x",
  } });
  expect(verify.status()).toBe(503);
  expect(await verify.json()).toMatchObject({ error: "CONTRACT_NOT_CONFIGURED" });
  const humans = await request.get("/api/humans/live");
  expect(await humans.json()).toEqual({ humans: [] });
});

test("an injected wallet connects without a project ID and unconfigured verification stays blocked", async ({ page }) => {
  // Test-only EIP-1193 provider. No real extension, wallet key or transaction is used.
  await page.addInitScript(() => {
    const permissionKey = "humanpass:test-provider-authorized";
    const accounts = ["0x1111111111111111111111111111111111111111"];
    Object.defineProperty(window, "ethereum", { configurable: true, value: {
      isMetaMask: true,
      on: () => {}, removeListener: () => {},
      request: async ({ method }: { method: string }) => {
        if (method === "eth_chainId") return "0x279f";
        if (method === "eth_accounts") return sessionStorage.getItem(permissionKey) ? accounts : [];
        if (method === "eth_requestAccounts" || method === "wallet_requestPermissions") {
          sessionStorage.setItem(permissionKey, "1");
          return method === "eth_requestAccounts" ? accounts : [{ parentCapability: "eth_accounts" }];
        }
        return [];
      },
    } });
  });
  await page.goto("/verify");
  await page.getByRole("button", { name: "Cüzdan Bağla", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Browser Wallet");
  await dialog.getByRole("button", { name: /Browser Wallet/ }).click();
  await expect(page.getByRole("button", { name: "Görevi Başlat", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Kamera ile Doğrula", exact: true })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("button", { name: "Görevi Başlat", exact: true })).toBeDisabled();
  await expect(page.getByText("Doğrulama Başarılı", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Bekleniyor", { exact: true })).toHaveCount(0);
});
