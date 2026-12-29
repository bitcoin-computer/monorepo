import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

const rootDir = path.dirname(fileURLToPath(import.meta.url))

function brandFavicon(): Plugin {
  const file = path.join(
    rootDir,
    "assets/logo/svg/BitcoinComputer-LogoOnly.svg"
  )

  const serve = (
    req: { url?: string },
    res: { setHeader: (name: string, value: string) => void; end: (body: string) => void },
    next: () => void
  ) => {
    if (req.url?.split("?")[0] !== "/favicon.svg") {
      next()
      return
    }
    res.setHeader("Content-Type", "image/svg+xml")
    res.end(fs.readFileSync(file, "utf8"))
  }

  return {
    name: "brand-favicon",
    configureServer(server) {
      server.middlewares.use(serve)
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve)
    },
  }
}

// index.html is the static brand book. The Vite app is preview.html so
// `npm start` still serves the book, and `npm run dev` opens the preview.
function previewAtRoot(): Plugin {
  const rewrite = (url: string | undefined) => {
    const pathname = url?.split("?")[0]
    if (pathname === "/") {
      return "/preview.html"
    }
    return url
  }

  return {
    name: "preview-at-root",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewrite(req.url)
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewrite(req.url)
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [brandFavicon(), previewAtRoot(), react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "./src"),
    },
  },
  optimizeDeps: {
    entries: ["preview.html"],
  },
  build: {
    rollupOptions: {
      input: path.resolve(rootDir, "preview.html"),
    },
  },
  server: {
    port: 5173,
  },
})
