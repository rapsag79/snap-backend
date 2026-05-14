import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    env: {
      DB_FILE: ':memory:',
    },
  },
})
