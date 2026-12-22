import { defineConfig } from 'vitest/config';

/** Chat A's folder uses 5183, Chat B's folder 5184. The built site is served 1000 lower. */
const port = Number(process.env.TOWN_PORT ?? (process.cwd().endsWith('CODEBASE_B') ? 5184 : 5183));

export default defineConfig({
  server: {
    port,
    strictPort: true,
    // The live server for other visitors: npm run worker
    proxy: { '/api': { target: 'http://localhost:8787', ws: true } },
  },
  preview: { port: port - 1000, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: { main: 'index.html', text: 'text/index.html' },
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/](three|postprocessing|meshoptimizer)[\\/]/ }] } },
    },
  },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
