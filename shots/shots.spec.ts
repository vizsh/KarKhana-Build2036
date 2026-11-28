import { test } from "@playwright/test";

/* Screenshot sweep for before/after comparisons. SHOTS_DIR=docs/context/screenshots/<label> npx playwright test -c shots */
const DIR = process.env.SHOTS_DIR ?? "docs/context/screenshots/latest";

const PAGES: [string, string, number?][] = [
  ["floor", "/floor", 22000],
  ["inspect", "/inspect", 12000],
  ["twins", "/twins/cnc-04", 16000],
  ["signals", "/signals", 2500],
  ["diagnosis", "/diagnosis", 2500],
  ["maintenance", "/maintenance", 2000],
  ["live", "/live", 2500],
  ["flow", "/flow", 2500],
  ["energy", "/energy", 2000],
  ["growth", "/growth", 7000],
];

test("landing, viewport by viewport", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/");
  await page.waitForTimeout(6000);
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const vh = await page.evaluate(() => window.innerHeight);
  let i = 0;
  for (let y = 0; y < total && i < 40; y += vh, i++) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${DIR}/landing-${String(i).padStart(2, "0")}.png` });
  }
});

for (const [name, path, wait] of PAGES) {
  test(`page ${name}`, async ({ page }) => {
    test.setTimeout(120_000);
    const r = await page.goto(path);
    if (!r || r.status() >= 400) test.skip(true, "route does not exist yet");
    await page.waitForTimeout(wait ?? 2000);
    await page.screenshot({ path: `${DIR}/${name}.png` });
  });
}

test("owner on a phone", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto("/owner");
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${DIR}/owner-mobile.png`, fullPage: true });
});
