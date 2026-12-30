import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Keep readable stack traces in Android WebView while diagnosing city startup.
  build: {
    minify: false,
    sourcemap: true,
  },
});
