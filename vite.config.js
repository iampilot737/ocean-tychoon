import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { localRooms } from './server/local.js'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    {
      name: 'ocean-offline',
      apply: 'build',
      writeBundle({ dir }, bundle) {
        const worker = readFileSync(
          new URL('./offline-worker.js', import.meta.url),
          'utf8',
        )
        const paths = [
          ...Object.keys(bundle).filter(
            (file) => file === 'index.html' || file.startsWith('assets/'),
          ),
          'manifest.webmanifest',
          'icon-192.png',
          'icon-512.png',
        ].sort()
        const hash = createHash('sha256').update(worker)
        for (const file of paths)
          hash.update(file).update(readFileSync(join(dir, file)))
        writeFileSync(
          join(dir, 'sw.js'),
          worker
            .replace(
              '__GAME_FILES__',
              JSON.stringify(paths.map((file) => '/' + file)),
            )
            .replace(
              '__GAME_VERSION__',
              JSON.stringify(hash.digest('hex').slice(0, 20)),
            ),
        )
      },
    },
    {
      name: 'local-rooms',
      configureServer: localRooms,
      configurePreviewServer: localRooms,
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/three/build/')) return 'three'
        },
      },
    },
  },
})
