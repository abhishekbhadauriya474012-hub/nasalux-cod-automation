import { defineConfig } from 'vitest/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    root: path.resolve(__dirname),
    include: ['tests/**/*.test.ts'],
    fileParallelism: false, // Run test files sequentially to share test DB cleanly
    testTimeout: 20000,
    hookTimeout: 20000,
    sequence: {
      concurrent: false,
    },
  },
});
