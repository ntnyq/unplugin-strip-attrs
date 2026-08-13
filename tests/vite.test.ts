import { createServer } from 'vite'
import { describe, expect, it } from 'vitest'
import stripAttrsPlugin from '../src/vite'

/**
 * Runs JSX through a real Vite development transform pipeline.
 *
 * @returns Transformed JSX module code.
 */
async function transformJsx(): Promise<string> {
  const server = await createServer({
    configFile: false,
    logLevel: 'silent',
    plugins: [stripAttrsPlugin()],
    server: {
      middlewareMode: true,
    },
  })

  try {
    try {
      const result = await server.pluginContainer.transform(
        'console.log(<div data-testid="probe" className="ok" />)',
        '/virtual-entry.jsx',
      )

      return result?.code || ''
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'pluginCode' in error &&
        typeof error.pluginCode === 'string'
      ) {
        return error.pluginCode
      }

      throw error
    }
  } finally {
    await server.close()
  }
}

describe('vite integration', () => {
  it('strips JSX before Vite compiles it', async () => {
    const code = await transformJsx()

    expect(code).not.toContain('data-testid')
    expect(code).toContain('className')
  })

  it('strips attributes from HTML entry files', async () => {
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      plugins: [stripAttrsPlugin()],
      server: {
        middlewareMode: true,
      },
    })

    try {
      const html = await server.transformIndexHtml(
        '/index.html',
        '<main data-testid="probe" class="ok"></main>',
      )

      expect(html).not.toContain('data-testid')
      expect(html).toContain('<main class="ok"></main>')
    } finally {
      await server.close()
    }
  })

  it('respects the configured HTML exclusion', async () => {
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      plugins: [stripAttrsPlugin({ exclude: [/\.html$/u] })],
      server: {
        middlewareMode: true,
      },
    })

    try {
      const input = '<main data-testid="keep"></main>'
      const html = await server.transformIndexHtml('/index.html', input)

      expect(html).toContain(input)
      expect(html).toContain('data-testid="keep"')
    } finally {
      await server.close()
    }
  })
})
