import { test } from "@playwright/test";

test("dev shot", async ({ page }) => {
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
  await page.goto(process.env.PAGE ?? "/");
  await page.waitForTimeout(Number(process.env.WAIT ?? 9000));
  if (process.env.SCROLLTO) {
    await page.locator(process.env.SCROLLTO).first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(Number(process.env.AFTER ?? 4000));
  }
  if (process.env.SCROLL) {
    await page.evaluate((y) => window.scrollTo(0, y), Number(process.env.SCROLL));
    await page.waitForTimeout(2500);
  }
  if (process.env.CLICK) {
    await page.getByRole("button", { name: process.env.CLICK, exact: true }).first().click();
    await page.waitForTimeout(Number(process.env.AFTER ?? 3500));
  }
  if (process.env.PROBE) console.log("PROBE", (await page.locator(process.env.PROBE).first().innerText()).slice(0, 200));
  await page.screenshot({ path: process.env.OUT ?? "shots/out/out.png" });
  console.log("ERRORS", JSON.stringify(errs.slice(0, 5)));
});
