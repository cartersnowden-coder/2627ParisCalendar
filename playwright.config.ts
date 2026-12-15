import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5174",
    viewport: { width: 375, height: 812 },
  },
  webServer: {
    command: "node scripts/test-server.mjs",
    url: "http://127.0.0.1:5174",
    timeout: 30000,
    reuseExistingServer: false,
  },
  reporter: "list",
});
