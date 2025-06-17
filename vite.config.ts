import { sentryVitePlugin } from "@sentry/vite-plugin";
import { defineConfig } from "vite";
import viteReact from "@vitejs/plugin-react";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import path from "path";

export default defineConfig({
  plugins: [
    TanStackRouterVite(),
    viteReact(),
    sentryVitePlugin({
      org: "ugc-platform",
      project: "odyssey",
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
