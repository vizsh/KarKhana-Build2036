import { test } from "@playwright/test";

/* Viewport-by-viewport sweep of a scrolling page (dev server). SWEEP_DIR, PAGE */
test("sweep", async ({ page }) => {
  test.setTimeout(400_000);
  const dir = process.env.SWEEP_DIR ?? "shots/out/sweep";
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  if (process.env.VW) await page.setViewportSize({ width: Number(process.env.VW), height: Number(process.env.VH ?? 844) });
  await page.goto(process.env.PAGE ?? "/");
  await page.waitForTimeout(12000);
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const vh = await page.evaluate(() => window.innerHeight);
  let i = 0;
  for (let y = 0; y < total && i < 60; y += vh * 0.9, i++) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${dir}/v-${String(i).padStart(2, "0")}.png` });
  }
  console.log("PAGES", i, "HEIGHT", total, "ERRORS", JSON.stringify(errs.slice(0, 3)));
});
