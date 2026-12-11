/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

const ARQUIVOS_PUBLICOS = ['manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']

/** Gera o sw.js com a lista de arquivos do build, para o app abrir sem internet. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_opcoes, bundle) {
      const arquivos = ['./', './index.html', ...ARQUIVOS_PUBLICOS.map((a) => `./${a}`), ...Object.keys(bundle).map((a) => `./${a}`)]
      const lista = [...new Set(arquivos)].filter((a) => !a.endsWith('.map'))
      const versao = createHash('sha256').update(lista.join('|')).digest('hex').slice(0, 10)
      const modelo = readFileSync(new URL('./pwa/sw.js', import.meta.url), 'utf8')
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: modelo.replace('__VERSAO__', versao).replace('__ARQUIVOS__', JSON.stringify(lista, null, 2)),
      })
    },
  }
}

export default defineConfig({
  // caminhos relativos: o app funciona em qualquer endereço (ex.: usuario.github.io/treino/)
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
  },
})
