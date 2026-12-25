import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      input: ['index.html', 'character-studio.html', 'studio.html', 'adventure.html'],
    },
  },
})
