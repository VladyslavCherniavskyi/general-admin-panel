import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  // .env потрібен лише для `npm run dev`. Під час `vite build` (у Docker)
  // змінні не потрібні — сервер читає їх з process.env під час запуску.
  if (command === "serve" && !env["BACKEND_API_URL"]) {
    throw new Error("BACKEND_API_URL is not set in .env");
  }

  return {
    plugins: [
      tanstackStart({
        server: { entry: "server" },
      }),
      react(),
      tailwindcss(),
    ],
    resolve: {
      tsconfigPaths: true,
    },
    server: {
      port: Number(env["PORT"]) || 3001,
      strictPort: true,
    },
  };
});
