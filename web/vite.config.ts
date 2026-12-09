import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import path from "node:path"
import { readFileSync } from "node:fs"

const pkg = JSON.parse(readFileSync(path.resolve(__dirname, "package.json"), "utf8")) as { version: string }

// In development the Beszel hub is reached through this proxy, the same way the Go server
// proxies it in production, so the browser only ever talks to one origin.
const hub = process.env.HUB_URL ?? "http://127.0.0.1:18091"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: {
    port: 5173,
    proxy: { "/api": { target: hub, changeOrigin: true } },
  },
})
