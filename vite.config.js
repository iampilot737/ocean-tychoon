import { localRooms } from './server/local.js'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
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
