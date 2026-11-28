import { test, expect, type Page } from "@playwright/test";

/* Smoke tests for the primary demo workflow. Run after `next build`: npx playwright test */

async function errorsOn(page: Page) {
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  return errs;
}

test("every workspace loads without runtime errors", async ({ page }) => {
  const errs = await errorsOn(page);
  for (const path of ["/", "/inspect", "/signals", "/diagnosis", "/maintenance", "/growth", "/energy", "/onboard", "/data", "/vision"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: /Karkhana AI, factory floor/i })).toBeVisible();
  }
  expect(errs).toEqual([]);
});

test("diagnosis responds to the scenario", async ({ page }) => {
  await page.goto("/diagnosis");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("spindle-bearing degradation");
  await page.getByRole("button", { name: "normal", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("No fault hypothesis");
  await page.getByRole("button", { name: "degraded", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("spindle-bearing degradation");
});

test("cost model recalculates and approval creates a work order", async ({ page }) => {
  await page.goto("/maintenance");
  const saving = page.getByText(/Planning saves/);
  await expect(saving).toBeVisible();
  const before = await saving.textContent();
  const slider = page.getByLabel("Unplanned downtime");
  await slider.fill("60");
  await expect(saving).not.toHaveText(before ?? "");
  await page.getByRole("button", { name: "Approve plan" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await expect(page.getByText("Scheduled", { exact: true }).first()).toBeVisible();
  // reset for repeatability
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reset demo" }).click();
});

test("signal workbench selects a peak and associates a component", async ({ page }) => {
  await page.goto("/signals");
  await expect(page.getByText("Features")).toBeVisible();
  const env = page.getByRole("img", { name: /Envelope spectrum/ });
  await env.click({ position: { x: 190, y: 90 } });
  await expect(page.getByText("Selected peak")).toBeVisible();
});

test("import workbench validates the sample dataset", async ({ page }) => {
  await page.goto("/data");
  await page.getByRole("button", { name: "Load the sample dataset" }).click();
  await page.getByRole("button", { name: "Validate" }).click();
  await expect(page.getByText(/duplicate timestamps dropped/)).toBeVisible();
  await expect(page.getByText(/3 missing values/)).toBeVisible();
  await expect(page.getByText("12800.0 Hz")).toBeVisible();
});

test("vision inspection flags the drawn defect", async ({ page }) => {
  await page.goto("/vision");
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(page.getByText(/Review|Reject/).first()).toBeVisible();
});

test("PVGIS route validates input", async ({ request }) => {
  const bad = await request.get("/api/pvgis?lat=999&lon=0");
  expect(bad.status()).toBe(400);
});
