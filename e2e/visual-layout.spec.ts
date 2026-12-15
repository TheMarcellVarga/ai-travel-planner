import { expect, test } from "@playwright/test";

test("homepage and planner remain usable at phone, tablet, and desktop widths", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Plan a route", exact: true })).toBeVisible();
    await expect(page.locator(".demo-destination")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.goto("/planner");
    await expect(page.getByLabel("What kind of trip?")).toBeVisible();
    await expect(page.getByRole("button", { name: "Compose new routes" })).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("demo account keeps unconnected features disabled", async ({ page }) => {
  await page.goto("/auth");
  await page.getByRole("button", { name: "Explore demo" }).click();
  await expect(page).toHaveURL("/saved");
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await page.getByRole("link", { name: "Demo", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your demo workspace." })).toBeVisible();
  await page.getByText("Account features", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Paid plans unavailable" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Upgrade To Pro" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/saved");
  await expect(page.getByRole("heading", { name: /Trips worth keeping/i })).toBeVisible();
});

test("landscapes wrap and trip ideas open editable briefs without submitting", async ({ page }) => {
  let requests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/trips/plan")) requests++;
  });
  await page.goto("/");
  const previous = page.getByRole("button", { name: "Previous landscape" });
  await previous.click();
  await expect(page.getByRole("link", { name: /Start a trip from Queenstown/ })).toBeVisible();
  await page.getByRole("button", { name: "Next landscape" }).click();
  await page.getByRole("link", { name: /Start a trip from Madeira/ }).click();
  const brief = page.getByLabel("What kind of trip?");
  await expect(brief).toHaveValue(/from Madeira/);
  await brief.fill("Hiking from Lisbon");
  await page.getByRole("button", { name: /10 days from Bali/ }).click();
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(/from Bali/);
  await page.goto("/");
  await page.getByRole("button", { name: "View all" }).click();
  await expect(page.locator(".demo-destination")).toHaveCount(9);
  await page.getByRole("link", { name: /days from Tulum/ }).click();
  await expect(brief).toHaveValue(/from Tulum/);
  await page.goto("/");
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(brief).toHaveValue(/-day trip from /);
  await expect(page.getByRole("button", { name: "Algorithm mode" })).toHaveAttribute("aria-pressed", "true");
  expect(requests).toBe(0);
});

test("mobile menu closes on Escape and navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.click();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await page.getByRole("navigation", { name: "Primary" }).getByText("Saved").click();
  await expect(page).toHaveURL(/\/saved$/);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
});

test("desktop planner fits the viewport while composing and comparing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/planner");
  await page.evaluate(() => document.fonts.ready);

  async function checkDashboard() {
    for (const [width, height] of [[1440, 900], [1512, 799], [1280, 720], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => {
        const bottom = document.querySelector(".route-studio__layout")!.getBoundingClientRect().bottom;
        const visiblePanels = document.querySelectorAll(
          ".route-studio__controls--open, .trip-settings, .route-studio__comparison, .route-studio__inspector"
        );
        return [...visiblePanels]
          .filter(panel => panel.clientHeight && Math.abs(panel.getBoundingClientRect().bottom - bottom) > 1)
          .map(panel => panel.className);
      }), { message: `Uneven panels at ${width} × ${height}` }).toEqual([]);
      await expect.poll(() => page.evaluate(() => {
        const panels = document.querySelectorAll(
          ".route-studio__controls, .trip-settings, .route-studio__comparison, .route-studio__inspector"
        );
        return [document.documentElement, ...panels]
          .filter((panel) => panel.scrollHeight > panel.clientHeight + 1 || panel.scrollWidth > panel.clientWidth + 1)
          .map((panel) => panel.className || panel.tagName);
      }), { message: `Overflow at ${width} × ${height}` }).toEqual([]);
    }
  }

  await checkDashboard();
  await page.getByLabel("What kind of trip?").fill("10 days from Lisbon with hiking and surf");
  await page.getByRole("button", { name: "Trip preferences" }).click();
  await expect(page.getByRole("button", { name: "Done", exact: true })).toBeInViewport();
  const heights = await page.locator(".planner-action, .trip-settings input, .trip-settings button")
    .evaluateAll(elements => elements.map(element => element.getBoundingClientRect().height));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  await checkDashboard();
  await page.getByRole("button", { name: "Compose new routes" }).click();
  await expect(page.getByRole("region", { name: "Ranked route options" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Route controls" })).toHaveAttribute("aria-expanded", "true");
  await checkDashboard();
  await page.getByRole("button", { name: "Route controls" }).click();
  await checkDashboard();
  await page.setViewportSize({ width: 320, height: 844 });
  await page.getByRole("button", { name: "Route controls" }).click();
  await page.getByRole("button", { name: "Trip preferences" }).click();
  const settings = page.locator(".trip-settings");
  await expect(settings).toBeVisible();
  expect(await settings.evaluate(panel => panel.scrollWidth - panel.clientWidth)).toBeLessThanOrEqual(1);
});
