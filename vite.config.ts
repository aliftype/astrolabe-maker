import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Use relative URLs so the built app works from any directory.
  base: './',
  // harfbuzzjs loads harfbuzz.wasm from next to its own module, which pre-bundling would move
  optimizeDeps: { exclude: ['harfbuzzjs'] },
  test: { include: ['test/**/*.test.ts'] },
});
