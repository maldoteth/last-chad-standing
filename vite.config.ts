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
        // Encode colour and a small alpha matte once, never on a player's device.
        const load = createRequire(import.meta.url);
        const { PNG } = load("pngjs");
        const jpeg = load("jpeg-js");
        for (const [file, input, limit, matte] of [
          ["panorama", "island-arena.png", 1440, false],
          ["duel", "intro-shift.png", 1280, false],
          ["fighters", "intro-fighters.png", 960, true],
          ["knuckles", "intro-punch.png", 640, true],
          ["palm", "intro-palm.png", 512, true],
        ] as const) {
          const src = PNG.sync.read(readFileSync(path.resolve(input)));
          const ratio = Math.max(1, src.width / limit);
          const width = Math.round(src.width / ratio), height = Math.round(src.height / ratio);
          const data = Buffer.alloc(width * height * 4);
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
              const from = (Math.floor(y * ratio) * src.width + Math.floor(x * ratio)) * 4;
              data.writeUInt32LE(src.data.readUInt32LE(from), (y * width + x) * 4);
            }
          }
          const source = jpeg.encode({ data, width, height }, 76).data;
          this.emitFile({ type: "asset", fileName: `island/${file}.jpg`, source });
          if (matte) {
            for (let i = 0; i < data.length; i += 4) {
              data[i] = data[i + 1] = data[i + 2] = 255;
              data[i + 3] = Math.round(data[i + 3] / 17) * 17;
            }
            const mask = PNG.sync.write({ data, width, height }, { colorType: 4 });
            this.emitFile({ type: "asset", fileName: `island/${file}-alpha.png`, source: mask });
          }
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

