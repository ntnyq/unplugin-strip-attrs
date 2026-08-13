import { describe, expect, it } from 'vitest'
import packageJson from '../package.json'

const RUNTIME_EXPORTS = [
  '.',
  './esbuild',
  './farm',
  './rolldown',
  './rollup',
  './rspack',
  './unloader',
  './vite',
  './webpack',
] as const

describe('package exports', () => {
  it.each(RUNTIME_EXPORTS)('exposes an ESM-only runtime for %s', entry => {
    const conditions = packageJson.exports[entry]

    expect(conditions.import).toMatch(/^\.\/dist\/.+\.mjs$/u)
    expect(conditions).not.toHaveProperty('require')
  })
})
