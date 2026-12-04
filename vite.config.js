import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function stripQuotes(val) {
  return String(val || '').trim().replace(/^['"]|['"]$/g, '')
}

function escapeAttr(val) {
  return String(val || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')
}

function devApiBasePlugin(devApiBase) {
  if (!devApiBase) return null
  return {
    name: 'cfsm-modern-dev-api-base',
    apply: 'serve',
    transformIndexHtml(html) {
      const meta = `<meta name="apiBase" content="${escapeAttr(devApiBase)}">`
      if (/<meta\b(?=[^>]*\bname=["']apiBase["'])[^>]*>/i.test(html)) {
        return html.replace(/<meta\b(?=[^>]*\bname=["']apiBase["'])[^>]*>/i, meta)
      }
      return html.replace('</head>', `  ${meta}\n</head>`)
    }
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const devApiBase = command === 'serve' ? stripQuotes(env.API_BASE || '') : ''
  const proxyTarget = stripQuotes(env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:8787')

  return {
    base: './',
    publicDir: false,
    plugins: [vue(), devApiBasePlugin(devApiBase)].filter(Boolean),
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src')
      }
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      emptyOutDir: true,
      sourcemap: false,
      target: ['es2022', 'chrome116', 'safari17', 'firefox120'],
      rollupOptions: {
        output: {
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash].[ext]'
        }
      }
    },
    server: {
      port: 5173,
      proxy: devApiBase
        ? undefined
        : {
            '/api': { target: proxyTarget, changeOrigin: true, secure: false, ws: true },
            '/admin': { target: proxyTarget, changeOrigin: true, secure: false },
            '/flags': { target: proxyTarget, changeOrigin: true, secure: false },
            '/os-icons': { target: proxyTarget, changeOrigin: true, secure: false }
          }
    }
  }
})
