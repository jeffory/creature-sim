import { configDefaults, defineConfig } from 'vitest/config'
export default defineConfig({ test: { exclude: [...configDefaults.exclude, '.claude/**', '.explore/**'], testTimeout: 60_000 } })
