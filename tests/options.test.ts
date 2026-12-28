import { describe, expect, it } from 'vitest'
import { resolveOptions } from '../src/core/options'
import { stripAttrs } from '../src/core/transform'

describe('options behavior', () => {
  it('uses default attrs of data-testid and data-cy only', () => {
    const options = resolveOptions({})

    expect(options.attrs).toStrictEqual(['data-testid', 'data-cy'])
  })

  it('resolves include/exclude/enforce/root defaults', () => {
    const options = resolveOptions({})

    expect(options.enforce).toBe('pre')
    expect(options.include).toStrictEqual([
      /\.(?:[cm]?[jt]sx|vue|svelte|html|astro|mdx)$/iu,
    ])
    expect(options.exclude).toStrictEqual([/\.d\.ts$/u])
    expect(options).toHaveProperty('root', expect.stringMatching(/./u))
  })

  it('defaults empty filter strings and preserves empty arrays', () => {
    const defaults = resolveOptions({})
    const empty = resolveOptions({ include: '', exclude: '' })
    const arrays = resolveOptions({ include: [], exclude: [] })

    expect(empty.include).toStrictEqual(defaults.include)
    expect(empty.exclude).toStrictEqual(defaults.exclude)
    expect(arrays.include).toStrictEqual([])
    expect(arrays.exclude).toStrictEqual([])
  })

  it('respects include/exclude/enforce/root overrides', () => {
    const include = [/\.foo$/u]
    const exclude = [/\.bar$/u]
    const options = resolveOptions({
      include,
      exclude,
      enforce: 'pre',
      // oxlint-disable-next-line typescript/no-deprecated -- Test legacy root support.
      root: '/tmp/project',
    })

    expect(options.include).toStrictEqual(include)
    expect(options.exclude).toStrictEqual(exclude)
    expect(options.enforce).toBe('pre')
    expect(options).toHaveProperty('root', '/tmp/project')
  })

  it('keeps attrs whose values match keepValues', () => {
    const options = resolveOptions({
      keepValues: [/^keep:/u],
    })

    const input = '<div data-testid="keep:stable" data-cy="drop-me" />'
    const result = stripAttrs(input, 'Comp.tsx', options)

    expect(result.code).toBe('<div data-testid="keep:stable" />')
  })

  it('keeps quoted attrs with escaped quotes in values', () => {
    const options = resolveOptions({
      keepValues: [String.raw`keep:\"stable`],
    })

    const input = String.raw`<div data-testid="keep:\"stable" data-cy="drop" />`
    const result = stripAttrs(input, 'EscapedQuote.tsx', options)

    expect(result.code).toBe(String.raw`<div data-testid="keep:\"stable" />`)
  })

  it('keeps bare attrs with slash-containing values', () => {
    const options = resolveOptions({
      keepValues: ['path/to/file'],
    })

    const input = '<div data-testid=path/to/file data-cy="drop" class="ok" />'
    const result = stripAttrs(input, 'BareSlash.svelte', options)

    expect(result.code).toBe('<div data-testid=path/to/file class="ok" />')
  })

  it('supports custom attrs via strings and regex', () => {
    const options = resolveOptions({
      attrs: ['data-test', /^data-e2e-/u],
    })

    const input =
      '<section data-test="smoke" data-e2e-id="abc" data-testid="keep-default-not-enabled" />'
    const result = stripAttrs(input, 'Comp.tsx', options)

    expect(result.code).toBe(
      '<section data-testid="keep-default-not-enabled" />',
    )
  })

  it('matches global regex patterns deterministically', () => {
    const options = resolveOptions({
      attrs: [/^data-/gu],
      caseSensitive: true,
    })

    const input =
      '<div data-one="1" data-two="2" data-three="3" class="ok"></div>'
    const result = stripAttrs(input, 'GlobalRegex.html', options)

    expect(result.code).toBe('<div class="ok"></div>')
  })

  it('supports keepAttrs string and regex patterns', () => {
    const options = resolveOptions({
      attrs: ['data-testid', 'data-cy', 'data-qa'],
      keepAttrs: ['data-cy', /^data-q/u],
    })

    const input = '<div data-testid="drop" data-cy="keep" data-qa="keep"></div>'
    const result = stripAttrs(input, 'KeepAttrs.tsx', options)

    expect(result.code).toContain('data-cy="keep"')
    expect(result.code).toContain('data-qa="keep"')
    expect(result.code).not.toContain('data-testid=')
  })

  it('runs keepAttrs callbacks only for removable attributes', () => {
    const seen: string[] = []
    const options = resolveOptions({
      keepAttrs: [
        ctx => {
          seen.push(ctx.attrName)

          return false
        },
      ],
    })

    const input =
      '<div class="card" data-testid="drop" aria-label="Card"></div>'
    const result = stripAttrs(input, 'KeepCallback.tsx', options)

    expect(seen).toStrictEqual(['data-testid'])
    expect(result.code).toBe('<div class="card" aria-label="Card"></div>')
  })

  it('supports ignoreTagNames string and regex patterns', () => {
    const options = resolveOptions({
      ignoreTagNames: ['section', /^Custom/u],
    })

    const input =
      '<section data-testid="a"></section><CustomBox data-cy="b"></CustomBox><div data-testid="c"></div>'
    const result = stripAttrs(input, 'IgnoreTags.tsx', options)

    expect(result.code).toContain('<section data-testid="a"></section>')
    expect(result.code).toContain('<CustomBox data-cy="b"></CustomBox>')
    expect(result.code).toContain('<div></div>')
  })

  it('supports caseSensitive positive and negative behavior', () => {
    const strict = resolveOptions({
      attrs: ['data-testid'],
      caseSensitive: true,
    })
    const loose = resolveOptions({
      attrs: ['data-testid'],
      caseSensitive: false,
    })

    const input = '<div DATA-TESTID="up" data-testid="down"></div>'
    const strictResult = stripAttrs(input, 'CaseStrict.tsx', strict)
    const looseResult = stripAttrs(input, 'CaseLoose.tsx', loose)

    expect(strictResult.code).toContain('DATA-TESTID="up"')
    expect(strictResult.code).not.toContain(' data-testid=')
    expect(looseResult.code).toBe('<div></div>')
  })
})
