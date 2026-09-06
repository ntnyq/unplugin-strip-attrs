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

  it('strips JSX nested inside retained attribute expressions', () => {
    const options = resolveOptions({})
    const input = `const view = (
  <Component
    fallback={<div data-testid="inner" />}
    render={() => <span data-cy="nested" />}
    data-testid="outer"
  />
)`

    const result = stripAttrs(input, 'NestedAttributes.tsx', options)

    expect(result.code).toContain('fallback={<div />}')
    expect(result.code).toContain('render={() => <span />}')
    expect(result.code).not.toContain('data-testid')
    expect(result.code).not.toContain('data-cy')
  })

  it('distinguishes generic arrows from JSX', () => {
    const options = resolveOptions({})
    const input = `
const pair = <T, U>(left: T, right: U) => [left, right]
const identity = <T = unknown>(value: T) => value
const example = '<div data-testid="keep-string"></div>'
export function View(){return <main data-testid="drop" />}
`

    const result = stripAttrs(input, 'Generics.tsx', options)

    expect(result.code).toContain(`'<div data-testid="keep-string"></div>'`)
    expect(result.code).toContain('return <main />')
  })

  it('scans template expressions without changing template text', () => {
    const options = resolveOptions({})
    const input = `const view = \`\${condition ? \`<div data-testid="keep"></div>\` : <span data-testid="drop" />}\``

    const result = stripAttrs(input, 'Template.tsx', options)

    expect(result.code).toContain('`<div data-testid="keep"></div>`')
    expect(result.code).toContain(': <span />')
  })

  it('preserves regex literals after statement blocks', () => {
    const options = resolveOptions({})
    const input = `
if (enabled) {}
/<div data-testid="keep-regex">/.test(value)
const view = <main data-testid="drop" />
`

    const result = stripAttrs(input, 'RegexAfterBlock.tsx', options)

    expect(result.code).toContain('/<div data-testid="keep-regex">/')
    expect(result.code).toContain('const view = <main />')
  })

  it('supports dollar-prefixed and Unicode JSX identifiers', () => {
    const options = resolveOptions({})
    const input =
      'const view = <><$Box data-testid="drop" /><Ü data-cy="drop" /></>'

    const result = stripAttrs(input, 'Identifiers.tsx', options)

    expect(result.code).toBe('const view = <><$Box /><Ü /></>')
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
