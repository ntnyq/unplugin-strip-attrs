import { describe, expect, it } from 'vitest'
import { resolveOptions } from '../src/core/options'
import { stripAttrs } from '../src/core/transform'

describe('astro transform', () => {
  it('preserves frontmatter while stripping template attributes', () => {
    const options = resolveOptions({})
    const input = `---
const example = '<div data-testid="keep-frontmatter"></div>'
---
<div data-testid="drop" class="ok"></div>`

    const result = stripAttrs(input, 'Page.astro', options)

    expect(result.code).toContain(
      `'<div data-testid="keep-frontmatter"></div>'`,
    )
    expect(result.code).toContain('<div class="ok"></div>')
  })

  it('preserves literals but still strips JSX inside template expressions', () => {
    const options = resolveOptions({})
    const input = `{condition ? '<span data-testid="keep-string"></span>' : <span data-testid="drop" />}`

    const result = stripAttrs(input, 'Expression.astro', options)

    expect(result.code).toContain(`'<span data-testid="keep-string"></span>'`)
    expect(result.code).toContain(': <span />')
  })
})
