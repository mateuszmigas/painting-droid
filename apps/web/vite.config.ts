import path from "node:path";
import react from "@vitejs/plugin-react";
import { defaultClientConditions, defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import packageJson from "../../package.json" with { type: "json" };

const isDesktop = "TAURI_ENV_PLATFORM" in process.env;

// Cloudflare Workers Builds (which sets WORKERS_CI) builds the site that the painting-droid Worker serves, and that
// Worker also hosts the Demo API, so those builds call it on their own origin: production and each PR preview use
// their own Worker. Other builds (desktop, Docker) keep the absolute URL from .env.production.
// Vite gives variables already in process.env priority over .env files.
if (process.env.WORKERS_CI && !process.env.VITE_DEMO_API_URL) {
  process.env.VITE_DEMO_API_URL = "/api/generate";
}

const configureResponse = () => {
  return {
    name: "configure-response-headers",
    configureServer: (server) => {
      server.middlewares.use((_req, res, next) => {
        res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
        res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        next();
      });
    },
  };
};

export default defineConfig(async (configEnv) => ({
  plugins: [react({ exclude: /\.solid\.tsx$/ }), solidPlugin({ include: /\.solid\.tsx$/ }), configureResponse()],
  build: {
    chunkSizeWarningLimit: 1024,
  },
  define: {
    "import.meta.env.mode": JSON.stringify(configEnv.mode),
    "import.meta.env.platform": JSON.stringify(
      "TAURI_ENV_PLATFORM" in process.env
        ? process.env.TAURI_ENV_PLATFORM
        : process.env.E2E_TESTS === "true"
          ? "e2e"
          : "web",
    ),
    "import.meta.env.version": JSON.stringify(packageJson.version),
  },
  clearScreen: false,
  server: {
    open: !isDesktop,
    port: isDesktop ? 1420 : 1421,
    strictPort: true,
    watch: {},
  },
  resolve: {
    // Use the onnxruntime-web build that loads its wasm from `env.backends.onnx.wasm.wasmPaths`
    // (set by transformers.js) instead of bundling a ~21 MB wasm file into the app.
    conditions: [...defaultClientConditions, "onnxruntime-web-use-extern-wasm"],
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "worker/**/*.test.ts"],
  },
}));
