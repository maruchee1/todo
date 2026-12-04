import { defineConfig, devices } from "@playwright/test";

const appPort = process.env.E2E_APP_PORT ?? "3100";

export default defineConfig({
  testDir: "e2e",
  // 모든 테스트가 DB 하나를 공유하고 테스트마다 비우므로 순서대로 실행한다.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${appPort}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: `http://localhost:${appPort}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
