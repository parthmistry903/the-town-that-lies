import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.TOWN_PORT ?? (process.cwd().endsWith('CODEBASE_B') ? 5184 : 5183)) - 1000;
const ci = !!process.env.CI;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: '.tmp/e2e',
  // Two at a time: this Mac has 8 GB and another chat is working too.
  workers: ci ? 1 : 2,
  fullyParallel: true,
  timeout: 45_000,
  retries: ci ? 1 : 0,
  reporter: [['line']],
  use: {
    baseURL: `http://localhost:${port}`,
    // The Chrome that is already installed. Nothing to download.
    channel: 'chrome',
    launchOptions: {
      args: ci
        ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
        : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
    },
  },
  projects: [
    // Without a graphics card every pixel is calculated by the processor, so CI looks through a small window
    {
      name: 'laptop',
      use: ci
        ? { viewport: { width: 480, height: 270 }, contextOptions: { reducedMotion: 'reduce' } }
        : { viewport: { width: 1280, height: 720 } },
    },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: { command: 'npm run build && npm run preview', port, reuseExistingServer: !ci, timeout: 60_000 },
});
