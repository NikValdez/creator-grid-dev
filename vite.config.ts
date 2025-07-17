import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import { defineConfig } from "vite";
import path from "path";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import viteReact from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    TanStackRouterVite(),
    viteReact(),
    sentryVitePlugin({
      org: "creatorgrid",
      project: "creatorgrid",
    }),
  ],

  resolve: {
    alias: {
      "~": __dirname,
      "@": path.resolve(__dirname, "./src"),
      "@cvx": path.resolve(__dirname, "./convex"),
    },
  },

  build: {
    sourcemap: true,
  },
});
