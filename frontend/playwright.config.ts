import { defineConfig } from "@playwright/test";

// E2E_DEV=1 runs against the dev server, which adds React's StrictMode checks.
const serve = process.env.E2E_DEV
  ? "npx vite --config vite.e2e.config.ts"
  : "npx vite build --config vite.e2e.config.ts && npx vite preview --config vite.e2e.config.ts";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 12_000 },
  // Each worker runs several video calls, all encoding on this machine.
  workers: 2,
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5183",
    channel: "chrome",
    actionTimeout: 10_000,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--autoplay-policy=no-user-gesture-required",
        // Chrome's separate capture process keeps crashing with the fake camera
        // on Windows, and after a few crashes the camera is gone for good.
        "--enable-features=RunVideoCaptureServiceInBrowserProcess",
      ],
    },
  },
  webServer: [
    {
      command: "npx tsx tests/support/e2e-server.ts",
      cwd: "../backend",
      url: "http://localhost:5101/api/health",
      timeout: 90_000,
    },
    { command: serve, url: "http://localhost:5183", timeout: 60_000 },
  ],
});
