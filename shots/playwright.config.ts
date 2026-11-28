import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  timeout: 120_000,
  workers: 1,
  use: { baseURL: "http://localhost:3100", viewport: { width: 1440, height: 900 }, launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } },
  webServer: { command: "npx next start -p 3100", cwd: "..", url: "http://localhost:3100", reuseExistingServer: true, timeout: 120_000 },
});
