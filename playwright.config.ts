import { defineConfig, devices } from '@playwright/test';

// The e2e suite builds the app under a GitHub-Pages-style sub-path (/visionlab/)
// and serves it with `vite preview`, so sub-path, refresh and offline behaviour
// are tested against the real production bundle.
const PORT = 4173;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}/visionlab/`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /responsive\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: {
    command: `npx cross-env BASE_PATH=/visionlab/ npx vite build && npx vite preview --port ${PORT} --strictPort --base /visionlab/`,
    url: `http://localhost:${PORT}/visionlab/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
