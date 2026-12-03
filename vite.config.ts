import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  define: {
    // The operative's portrait is optional. Whether the file exists is decided
    // once, when the build or dev server starts, so an absent file is never
    // requested. Adding it later needs a dev-server restart or a rebuild.
    __HAS_OPERATIVE_PORTRAIT__: JSON.stringify(
      existsSync(fileURLToPath(new URL('./public/assets/portrait/operative.png', import.meta.url)))
    ),
  },
  build: {
    rollupOptions: {
      output: {
        // Phaser is large, keep it in its own cacheable chunk
        manualChunks(id: string): string | undefined {
          return id.includes('node_modules/phaser') ? 'phaser' : undefined;
        },
      },
    },
  },
});
