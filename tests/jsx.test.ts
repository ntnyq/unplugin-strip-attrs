import { describe, expect, it } from 'vitest'
import { resolveOptions } from '../src/core/options'
import { stripAttrs } from '../src/core/transform'
import { registerOptionMatrixTests } from './helpers/option-matrix'

describe('jsx/tsx transform', () => {
  it('removes default testing attrs in jsx', () => {
    const options = resolveOptions({})
    const input = `<button data-testid="submit" className="btn" data-cy="btn-submit">Send</button>`
    const result = stripAttrs(input, 'Button.tsx', options)

    expect(result.code).toBe('<button className="btn">Send</button>')
  })

  it('handles fragment with expression values and comments', () => {
    const options = resolveOptions({})
    const input = `
export function View() {
  return (
    <>
      {/* keep comment */}
      <button data-testid={isProd ? 'prod' : 'dev'} disabled data-cy="cta" className="btn">Go</button>
      <input data-test-id={id} aria-label="n" />
    </>
  )
}
`

    const result = stripAttrs(input, 'View.jsx', options)

    expect(result.code).toContain('{/* keep comment */}')
    expect(result.code).toMatch(
      /<button\s+disabled\s+className="btn">Go<\/button>/u,
    )
    expect(result.code).toContain('<input data-test-id={id} aria-label="n" />')
    expect(result.code).not.toContain('data-testid=')
    expect(result.code).not.toContain('data-cy=')
  })

  it('handles regex literals and comments inside attribute expressions', () => {
    const options = resolveOptions({})
    const input = `
<div data-testid={/}/.test(value) ? 'a>b' : 'c'} className="regex" />
<div data-testid={/* } */ value} className="comment" />
`

    const result = stripAttrs(input, 'Expressions.jsx', options)

    expect(result.code).toContain('<div className="regex" />')
    expect(result.code).toContain('<div className="comment" />')
  })

  it('strips compact JSX without changing JavaScript literals', () => {
    const options = resolveOptions({})
    const input = `
const example = '<div data-testid="keep-string"></div>'
const pattern = /<div data-testid="keep-regex">/
// <div data-testid="keep-comment"></div>
export function View(){return<div data-testid="drop" className="ok" />}
`

    const result = stripAttrs(input, 'Compact.jsx', options)

    expect(result.code).toContain(`'<div data-testid="keep-string"></div>'`)
    expect(result.code).toContain('/<div data-testid="keep-regex">/')
    expect(result.code).toContain('// <div data-testid="keep-comment"></div>')
    expect(result.code).toContain('return<div className="ok" />')
  })

  it('does not treat apostrophes in JSX text as JavaScript strings', () => {
    const options = resolveOptions({})
    const input =
      'export function View(){return <><p>don\'t</p><span data-testid="drop">stop</span></>}'

    const result = stripAttrs(input, 'Text.jsx', options)

    expect(result.code).toContain("<p>don't</p><span>stop</span>")
  })

  it('preserves literals after TSX generic parameter lists', () => {
    const options = resolveOptions({})
    const input = `
const identity = <T,>(value: T) => value
const example = '<div data-testid="keep-string"></div>'
export function View(){return <div data-testid="drop" />}
`

    const result = stripAttrs(input, 'Generic.tsx', options)

    expect(result.code).toContain(`'<div data-testid="keep-string"></div>'`)
    expect(result.code).toContain('return <div />')
  })

  registerOptionMatrixTests('jsx', 'jsx', {
    attrsInput:
      '<div data-qa="x" data-e2e-id="abc" data-testid="keep" data-cy="keep" />',
    keepAttrsInput: '<div data-testid="drop" data-cy="keep" data-qa="keep" />',
    keepValuesInput:
      '<a data-testid="keep-me"></a><b data-cy="stable:42"></b><c data-cy="drop"></c>',
    ignoreTagsInput:
      '<section data-testid="a"></section><UiCard data-cy="b"></UiCard><div data-testid="c"></div>',
    caseSensitiveInput: '<div DATA-CY="UP" data-cy="down"></div>',
  })
})
