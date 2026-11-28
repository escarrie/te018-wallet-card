import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results",
  // Base partagée : exécution séquentielle.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL,
    locale: "fr-BE",
    timezoneId: "Europe/Brussels",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 45_000,
    actionTimeout: 15_000,
  },
  projects: [
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        storageState: "tests/e2e/.auth/admin.json",
      },
      testIgnore: /.*\.desktop\.spec\.ts/,
    },
    // Décision 9 : chaque écran est aussi vérifié en tablette portrait et sur PC.
    {
      name: "tablette",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 820, height: 1180 },
        hasTouch: true,
        storageState: "tests/e2e/.auth/admin.json",
      },
      testIgnore: [/.*\.desktop\.spec\.ts/, /auth\.spec\.ts/],
    },
    {
      name: "pc",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        storageState: "tests/e2e/.auth/admin.json",
      },
      testIgnore: [/auth\.spec\.ts/],
    },
  ],
});
