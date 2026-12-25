import { defineConfig, devices } from "@playwright/test";

/**
 * The whole story against testnet: the real app (built with NEXT_PUBLIC_ELDIA_API_URL), the real
 * API and its relayer, real signatures from a browser key. Nothing is stubbed.
 *
 *   bun run --cwd apps/api dev                                       (API on :3001)
 *   NEXT_PUBLIC_ELDIA_API_URL=http://localhost:3001 bun run build    (in apps/app)
 *   bun run e2e:live
 *
 * It spends testnet fees and takes a couple of minutes, so it is not part of `e2e`.
 */
const PORT = 3101;

export default defineConfig({
  testDir: "./e2e",
  testMatch: /live\.spec\.ts$/,
  workers: 1,
  timeout: 300_000,
  expect: { timeout: 60_000 },
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", ...devices["Pixel 5"] },
  webServer: {
    command: `bun run start --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
