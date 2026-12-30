import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages serves the site from /Loci/
/** List the code and fonts so the app can save them all for offline use. */
const parts = { name: 'parts', writeBundle({ dir }: { dir?: string }) { const d = dir ?? 'dist'; writeFileSync(join(d, 'parts.json'), JSON.stringify(readdirSync(join(d, 'assets')).filter((f) => /\.(js|css|woff2)$/.test(f)).map((f) => `assets/${f}`))); } };
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? process.env.BASE ?? '/Loci/' : '/',
  plugins: [parts, react()],
  build: { chunkSizeWarningLimit: 900 },
}))
