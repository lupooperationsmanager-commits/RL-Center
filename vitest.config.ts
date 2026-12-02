import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@rl-center/domain': path.resolve(__dirname, 'packages/domain/src/index.ts'),
      '@rl-center/database': path.resolve(__dirname, 'packages/database/src/index.ts'),
      '@rl-center/bridge-protocol': path.resolve(__dirname, 'packages/bridge-protocol/src/index.ts'),
    },
  },
  test: {
    include: ['packages/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20000,
  },
})
