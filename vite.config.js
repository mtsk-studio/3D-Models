import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

export default defineConfig({
  base: './',
  publicDir: '.gallery/public',
  plugins: [
    {
      // Keep the app bundle stable across uploads, with a fast first render even offline.
      name: 'catalog-snapshot',
      generateBundle(_, bundle) {
        const entry = Object.values(bundle).find((file) => file.type === 'chunk' && file.isEntry)
        if (entry)
          this.emitFile({
            type: 'asset',
            fileName: 'viewer.json',
            source: JSON.stringify({ entry: entry.fileName }),
          })
      },
      transformIndexHtml() {
        const data = readFileSync('.gallery/catalog.json', 'utf8').replaceAll('<', '\\u003c')
        return [
          {
            tag: 'script',
            attrs: { type: 'application/json', id: 'initial-catalog' },
            children: data,
            injectTo: 'body',
          },
        ]
      },
    },
  ],
})
