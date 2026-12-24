import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const DEFAULT_SITE_URL = 'https://manjunath-27-idea.github.io/SOMA/'
const SEO_PUBLIC_FILES = {
  'robots.txt': 'text/plain; charset=utf-8',
  'sitemap.xml': 'application/xml; charset=utf-8',
  'site.webmanifest': 'application/manifest+json; charset=utf-8',
  'llms.txt': 'text/plain; charset=utf-8',
}

function siteUrlPlugin(siteUrl, command) {
  const replaceSiteUrl = (text) => text.replaceAll('__SITE_URL__', siteUrl)

  return {
    name: 'soma-site-url',

    transformIndexHtml(html) {
      return replaceSiteUrl(html)
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url || '').split('?')[0]
        const base = server.config.base || '/'
        const relativePath = urlPath.startsWith(base)
          ? urlPath.slice(base.length)
          : urlPath.replace(/^\//, '')

        if (!(relativePath in SEO_PUBLIC_FILES)) return next()

        const filePath = path.join(server.config.root, 'public', relativePath)
        if (!fs.existsSync(filePath)) return next()

        res.statusCode = 200
        res.setHeader('Content-Type', SEO_PUBLIC_FILES[relativePath])
        res.end(replaceSiteUrl(fs.readFileSync(filePath, 'utf8')))
      })
    },

    closeBundle() {
      if (command !== 'build') return
      const outDir = path.resolve(process.cwd(), 'dist')
      for (const file of Object.keys(SEO_PUBLIC_FILES)) {
        const filePath = path.join(outDir, file)
        if (!fs.existsSync(filePath)) continue
        fs.writeFileSync(filePath, replaceSiteUrl(fs.readFileSync(filePath, 'utf8')))
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, '.', '');
  const siteUrl = (env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/?$/, '/');

  return {
    base: env.VITE_BASE || (mode === 'production' ? '/SOMA/' : '/'),
    plugins: [react(), siteUrlPlugin(siteUrl, command)],
    server: {
      port: 5173,
      host: true
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('three') || id.includes('@react-three')) return 'three-vendor';
              return 'vendor';
            }
            // Atlas content is fetched per layer from public/atlas/*.json, so
            // there are no per-system anatomy chunks left to split here.
          }
        }
      }
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        'lucide-react'
      ]
    }
  };
});
