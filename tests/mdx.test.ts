import { describe, expect, it } from 'vitest'
import { resolveOptions } from '../src/core/options'
import { stripAttrs } from '../src/core/transform'

describe('mdx transform', () => {
  it('preserves fenced examples while stripping rendered JSX', () => {
    const options = resolveOptions({})
    const input = `~~~jsx
<div data-testid="keep-example" />
~~~

Inline: \`<span data-testid="keep-inline" />\`

<div data-testid="drop" className="ok" />`

    const result = stripAttrs(input, 'Guide.mdx', options)

    expect(result.code).toContain('<div data-testid="keep-example" />')
    expect(result.code).toContain('<span data-testid="keep-inline" />')
    expect(result.code).toContain('<div className="ok" />')
  })

  it('preserves tag-like strings inside MDX expressions', () => {
    const options = resolveOptions({})
    const input = `{show ? '<span data-testid="keep-string"></span>' : null}
<span data-testid="drop" />`

    const result = stripAttrs(input, 'Expression.mdx', options)

    expect(result.code).toContain(`'<span data-testid="keep-string"></span>'`)
    expect(result.code).toContain('<span />')
  })
})
