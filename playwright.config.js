import { defineConfig } from '@playwright/test';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
export default defineConfig({ testDir: 'tests/e2e', timeout: 240000, workers: 1, retries: 0, reporter: [['list']], use: { baseURL: 'http://localhost:4173', launchOptions: { args, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) }, viewport: { width: 960, height: 540 } }, webServer: { command: 'npx vite preview --port 4173', url: 'http://localhost:4173', reuseExistingServer: true } });
