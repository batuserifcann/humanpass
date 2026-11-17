import { expect, test, type Page } from "@playwright/test";

const DEMO_WALLET = "0x1111111111111111111111111111111111111111";
const DEMO_TX = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const HUMAN_UNTIL = Math.floor(Date.now() / 1000) + 600;
const HUMAN_UNTIL_HEX = `0x${HUMAN_UNTIL.toString(16).padStart(64, "0")}`;
const BOOL_TRUE = `0x${"0".repeat(63)}1`;
const BOOL_FALSE = `0x${"0".repeat(64)}`;

type RouteCheck = {
  path: string;
  heading: string | RegExp;
  evidence?: string;
};

const ROUTES: RouteCheck[] = [
  { path: "/", heading: /AI ajanları interneti istila ediyor\./i, evidence: "landing" },
  { path: "/demo", heading: "60 Saniyelik Demo" },
  { path: "/verify", heading: "HumanPass Doğrulama", evidence: "verify-page" },
  { path: "/vote", heading: "Korumalı Oylama", evidence: "vote-page" },
  { path: "/rewards", heading: "HumanPass Korumalı Ödüller", evidence: "rewards-page" },
  { path: "/status", heading: "Kanıt Durumu" },
  { path: "/humans", heading: "Canlı Kanıt Akışı" },
  { path: "/simulator", heading: "Bot Saldırı Simülatörü" },
  { path: "/developers", heading: /HumanPass.*Entegre Edin/i, evidence: "developers-page" },
  { path: "/activity", heading: "Zincir Aktivitesi" },
  { path: "/health", heading: "Sistem Sağlığı" },
] as const;

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

async function saveEvidence(page: Page, name: string) {
  const viewport = page.viewportSize();
  const suffix = viewport ? `${viewport.width}x${viewport.height}` : "default";
  await page.screenshot({ path: `.sisyphus/evidence/${name}-${suffix}.png`, fullPage: true });
}

async function openMobileNavIfNeeded(page: Page) {
  const menuButton = page.getByRole("button", { name: "Menü" });
  if (await menuButton.isVisible()) {
    await menuButton.click();
  }
}

async function expectNavStructure(page: Page) {
  const nav = page.getByRole("navigation", { name: "Global navigation" });
  // Wait for handlers, including on mobile pages where the wallet is inside
  // the collapsed menu. SSR visibility alone does not establish interactivity.
  await expect(nav).toHaveAttribute("data-hydrated", "true");
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("link", { name: "HumanPass" })).toBeVisible();

  await openMobileNavIfNeeded(page);

  await expect(page.getByRole("link", { name: "Developers", exact: true })).toBeVisible();

  const dropdownButton = page.getByRole("button", { name: /Kullanım Alanları/ });
  if (await dropdownButton.isVisible()) {
    await dropdownButton.click();
    await expect(page.getByRole("menuitem", { name: "Oylama" })).toHaveAttribute("href", "/vote");
    await expect(page.getByRole("menuitem", { name: "Ödüller" })).toHaveAttribute("href", "/rewards");
  } else {
    await expect(page.locator("#mobile-nav").getByText("Kullanım Alanları")).toBeVisible();
    await expect(page.getByRole("link", { name: "Oylama", exact: true })).toHaveAttribute("href", "/vote");
    await expect(page.getByRole("link", { name: "Ödüller", exact: true })).toHaveAttribute("href", "/rewards");
  }

  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await expect(nav.getByRole("link", { name: "Canlı İnsanlar", exact: true })).toHaveCount(0);
  }

  await expect(page.locator('[data-testid="wallet-connect"]:visible').first()).toBeVisible();
}

async function connectMockWallet(page: Page) {
  await page.addInitScript((wallet) => {
    window.localStorage.setItem("humanpass:e2e-wallet", JSON.stringify({ address: wallet }));
  }, DEMO_WALLET);
}

async function installDemoMocks(page: Page) {
  const state = {
    verified: false,
    voted: false,
    results: { sdk: 0, votes: 0, events: 0 },
  };

  await page.route("**/api/e2e/rpc", async (route) => {
    const body = route.request().postDataJSON() as { method?: string; params?: unknown[]; id?: number };

    if (body.method === "eth_chainId") {
      await route.fulfill({ json: { jsonrpc: "2.0", id: body.id, result: "0x279f" } });
      return;
    }

    if (body.method === "eth_call") {
      const [call] = (body.params ?? []) as [{ data?: string }];
      const data = call?.data ?? "";
      const result = data.startsWith("0xf72c436f")
        ? state.verified
          ? BOOL_TRUE
          : BOOL_FALSE
        : data.startsWith("0xe3d3f381")
          ? state.verified
            ? HUMAN_UNTIL_HEX
            : `0x${"0".repeat(64)}`
          : "0x";

      await route.fulfill({ json: { jsonrpc: "2.0", id: body.id, result } });
      return;
    }

    await route.fulfill({ json: { jsonrpc: "2.0", id: body.id, result: "0x0" } });
  });

  await page.route("**/api/challenge/start", async (route) => {
    await route.fulfill({
      json: {
        challengeId: "demo-challenge",
        nonce: "demo-nonce",
        issuedAt: Date.now(),
        expiresAt: Date.now() + 120_000,
        type: "number_sequence",
        numbers: [4, 2, 9, 1, 7],
        message: "HumanPass demo challenge",
      },
    });
  });

  await page.route("**/api/challenge/verify", async (route) => {
    state.verified = true;
    await route.fulfill({
      json: {
        status: "verified",
        txHash: DEMO_TX,
        validUntil: HUMAN_UNTIL,
        contractAddress: "0x1234567890abcdef1234567890abcdef12345678",
      },
    });
  });

  await page.route("**/api/proof/status?**", async (route) => {
    await route.fulfill({
      json: {
        address: DEMO_WALLET,
        status: state.verified ? "verified" : "not_verified",
        humanUntil: state.verified ? HUMAN_UNTIL : 0,
        secondsRemaining: state.verified ? 600 : 0,
        latestTxHash: state.verified ? DEMO_TX : undefined,
      },
    });
  });

  await page.route("**/api/humans/live", async (route) => {
    await route.fulfill({
      json: {
        humans: state.verified
          ? [
              {
                address: "0x1111...1111",
                fullAddress: DEMO_WALLET,
                status: "verified",
                humanUntil: HUMAN_UNTIL * 1000,
                secondsRemaining: 600,
                txHash: DEMO_TX,
              },
            ]
          : [],
      },
    });
  });

  await page.route(url => url.pathname === "/api/activity", async (route) => {
    await route.fulfill({
      json: {
        fromBlock: "0",
        events: state.verified
          ? [
              {
                type: "ISSUED",
                user: DEMO_WALLET,
                logIndex: 0,
                txHash: DEMO_TX,
                blockNumber: "12345",
                validUntil: HUMAN_UNTIL,
              },
            ]
          : [],
      },
    });
  });

  await page.route("**/api/health", route => route.fulfill({ json: {
    ok: true, app: { ready: true }, blockchain: { ready: true, issues: [] }, chainId: 10143,
    rpc: "ok", contract: "ok", verifier: { address: DEMO_WALLET, hasGas: true, balanceMON: "1.0000" },
    config: { contractConfigured: true, deployBlockConfigured: false },
  } }));

  await page.route("**/api/vote/results", async (route) => {
    await route.fulfill({ json: { results: state.results } });
  });

  await page.route("**/api/vote", async (route) => {
    if (state.voted) {
      await route.fulfill({ status: 409, json: { error: "ALREADY_VOTED" } });
      return;
    }

    state.voted = true;
    state.results.votes += 1;
    await route.fulfill({ json: { success: true, results: state.results } });
  });
}

test.beforeEach(async ({ page }) => {
  await installDemoMocks(page);
});

test("landing page loads with nav and CTAs", async ({ page }) => {
  await page.goto("/");

  await openMobileNavIfNeeded(page);
  const dropdownButton = page.getByRole("button", { name: /Kullanım Alanları/ });

  await expect(page.getByRole("link", { name: "HumanPass" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Doğrula", exact: true })).toBeVisible();
  if (await dropdownButton.isVisible()) {
    await dropdownButton.click();
    await expect(page.getByRole("menuitem", { name: "Oylama", exact: true })).toBeVisible();
  } else {
    await expect(page.getByRole("link", { name: "Oylama", exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Doğrulamaya Git", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Oylama demosu/i })).toBeVisible();
  await saveEvidence(page, "landing");
});

test("vote page without wallet shows blocked state", async ({ page }) => {
  await page.goto("/vote");

  await expect(page.getByRole("heading", { name: "Korumalı Oylama" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cüzdanınızı Bağlayın" })).toBeVisible();
  await expect(page.getByText("Korumalı oylamaya katılmak için Monad Testnet cüzdanınızı bağlamanız gerekiyor.")).toBeVisible();
});

test("full verified human voting demo flow", async ({ page }) => {
  test.slow();
  await connectMockWallet(page);

  await page.goto("/verify");
  await expect(page.getByRole("heading", { name: "HumanPass Doğrulama" })).toBeVisible();
  await expect(page.getByTestId("wallet-connect").first()).toContainText("0x1111...1111");
  await saveEvidence(page, "verify-page");

  await page.getByRole("button", { name: "Görevi Başlat" }).click();
  for (const number of [4, 2, 9, 1, 7]) {
    await page.getByRole("button", { name: String(number) }).click();
  }
  await expect(page.getByText("Doğrulama Başarılı")).toBeVisible();

  await page.goto("/status");
  await expect(page.getByRole("heading", { name: "Kanıt Durumu" })).toBeVisible();
  await expect(page.getByText("Doğrulandı").first()).toBeVisible();
  await expect(page.getByText(DEMO_WALLET)).toBeVisible();
  await saveEvidence(page, "status-page");

  await page.goto("/humans");
  await expect(page.getByRole("heading", { name: "Canlı Kanıt Akışı" })).toBeVisible();
  await expect(page.getByRole("main").getByText("0x1111...1111").first()).toBeVisible();
  await saveEvidence(page, "humans-page");

  await page.goto("/vote");
  await expect(page.getByRole("heading", { name: "Korumalı Oylama" })).toBeVisible();
  await expect(page.getByText("Doğrulandı").first()).toBeVisible();
  await saveEvidence(page, "vote-page");

  await page.getByRole("button", { name: /Oy Ver/ }).first().click();
  await expect(page.getByText("Oy Kaydedildi")).toBeVisible();
  await expect(page.getByText("Zaten oy kullandınız")).toBeVisible();

  await page.evaluate(() => window.localStorage.removeItem("humanpass:e2e-wallet"));
});

test("voting twice shows Already voted", async ({ page }) => {
  test.slow();
  await connectMockWallet(page);

  await page.goto("/verify");
  await page.getByRole("button", { name: "Görevi Başlat" }).click();
  for (const number of [4, 2, 9, 1, 7]) {
    await page.getByRole("button", { name: String(number) }).click();
  }
  await expect(page.getByText("Doğrulama Başarılı")).toBeVisible();

  await page.goto("/vote");
  await page.getByRole("button", { name: /Oy Ver/ }).first().click();
  await expect(page.getByText("Oy Kaydedildi")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Oy Ver/ }).first().click();
  await expect(page.getByText("Zaten Oy Kullanıldı")).toBeVisible();
});

for (const route of ROUTES) {
  test(`route ${route.path} loads Turkish UI without app console errors`, async ({ page }) => {
    const consoleErrors: string[] = [];
    const onConsole = (message: { type(): string; text(): string; location(): { url: string } }) => {
      const url = message.location().url;
      if (message.type() === "error" && (url.includes("127.0.0.1:3100") || url.includes("/_next/"))) {
        consoleErrors.push(message.text());
      }
    };
    const pageErrors: string[] = [];
    page.on("console", onConsole);
    page.on("pageerror", error => pageErrors.push(error.message));
    await page.goto(route.path);
    await expect(page.getByRole("heading", { name: route.heading }).first()).toBeVisible();
    await expectNavStructure(page);
    expect(await page.content()).not.toMatch(EMOJI_REGEX);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    if (route.evidence) await saveEvidence(page, route.evidence);
  });
}

test("wallet connection offers a browser wallet without a WalletConnect ID", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cüzdan Bağla", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Browser Wallet");
});

for (const code of ["VERIFIER_NOT_CONFIGURED", "VERIFIER_INSUFFICIENT_FUNDS", "PROOF_RECEIPT_MISMATCH", "PROOF_ISSUANCE_UNAVAILABLE", "WRONG_RPC_CHAIN"]) {
  test(`verification failure ${code} never displays success`, async ({ page }) => {
    await connectMockWallet(page);
    await page.route("**/api/challenge/verify", route => route.fulfill({ status: 503, json: { error: code } }));
    await page.goto("/verify");
    await page.getByRole("button", { name: "Görevi Başlat" }).click();
    for (const number of [4, 2, 9, 1, 7]) await page.getByRole("button", { name: String(number), exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(page.getByText("Doğrulama Başarılı", { exact: true })).toHaveCount(0);
  });
}
