import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { NodeGlobalsPolyfillPlugin } from "@esbuild-plugins/node-globals-polyfill";

// https://vitejs.dev/config/
export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    {
      name: "island-opening-art",
      apply: "build",
      generateBundle() {
        // Encode once at publish time. The transparent brand assets stay lossless.
        const load = createRequire(import.meta.url);
        const { PNG } = load("pngjs");
        const jpeg = load("jpeg-js");
        for (const [file, input] of [
          ["bay", "island-arena.png"],
          ["cast", "public/island/ringside.png"],
          ["portrait", "public/island/ringside-mobile.png"],
        ]) {
          const pixels = PNG.sync.read(readFileSync(path.resolve(input)));
          let quality = 81;
          let source = jpeg.encode(pixels, quality).data;
          while (source.length > 505000 && quality > 57) {
            quality -= 8;
            source = jpeg.encode(pixels, quality).data;
          }
          this.emitFile({ type: "asset", fileName: `island/${file}.jpg`, source });
        }
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  define: {
    'global': 'globalThis',
    'process.env': {},
  },
  optimizeDeps: {
    include: ['@privy-io/react-auth', 'wagmi', 'viem'],
    esbuildOptions: {
      define: {
        global: 'globalThis'
      },
      plugins: [
        NodeGlobalsPolyfillPlugin({
          buffer: true,
          process: true,
        }),
      ]
    }
  },
  build: {
    commonjsOptions: {
      transformMixedEsModules: true,
    },
    rollupOptions: {
      output: {
        // Prevent wagmi/viem from being split into separate chunks
        // This fixes "Cannot access 'X' before initialization" errors
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            if (id.includes('wagmi') || id.includes('viem') || id.includes('@privy-io')) {
              return 'vendor-wallet';
            }
          }
        },
      }
    }
  }
}));

