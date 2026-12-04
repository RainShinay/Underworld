import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const BUILD_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    define: {
      __BUILD_ID__: JSON.stringify(BUILD_ID),
      // Production API origin. Baked at build time so an installed app does not
      // depend on the shell environment of the person who launches it.
      __UNDERWORLD_API_URL__: JSON.stringify(process.env.UNDERWORLD_API_URL || '')
    }
  },
  preload: {
    // Песочница preload не умеет require() npm-пакеты: @electron-toolkit/preload
 // должен попасть в бандл, иначе окно останется без window.electron.
 plugins: []
  },
  renderer: {
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
          tray: resolve('src/renderer/tray.html')
        }
      }
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [react(), tailwindcss()]
  }
})