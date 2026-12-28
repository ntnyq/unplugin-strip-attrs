import { afterEach, describe, expect, it, vi } from 'vitest'
import bun from '../src/bun'
import stripAttrsPlugin from '../src/rollup'

describe('Bun adapter', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('creates a Bun build plugin', () => {
    vi.stubGlobal('Bun', {
      version: '1.2.22',
      semver: { satisfies: () => true },
    })

    expect(bun()).toMatchObject({
      name: 'unplugin-strip-attrs',
      setup: expect.any(Function) as unknown,
    })
  })
})

describe('plugin transform result', () => {
  it('returns a source map for changed modules', async () => {
    const plugin = stripAttrsPlugin()
    const { transform } = plugin

    // oxlint-disable-next-line vitest/no-conditional-in-test
    if (!transform) {
      throw new Error('Expected the Rollup adapter to expose transform')
    }

    const handler =
      // oxlint-disable-next-line vitest/no-conditional-in-test
      typeof transform === 'function' ? transform : transform.handler
    const input = '<div data-testid="drop" className="ok" />'
    const result: unknown = await Reflect.apply(handler, {}, [
      input,
      '/project/Component.jsx',
    ])

    expect(result).toStrictEqual({
      code: '<div className="ok" />',
      map: expect.objectContaining({
        mappings: expect.any(String) as unknown,
        sources: ['/project/Component.jsx'],
        sourcesContent: [input],
        version: 3,
      }) as unknown,
    })
  })
})
