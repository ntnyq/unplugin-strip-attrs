import { describe, expect, it } from 'vitest'
import { resolveOptions } from '../src/core/options'
import { stripAttrs } from '../src/core/transform'
import { registerOptionMatrixTests } from './helpers/option-matrix'

describe('html transform', () => {
  it('keeps comments and script text untouched', () => {
    const options = resolveOptions({})
    const input = `
<!-- <div data-testid="in-comment"></div> -->
<main data-testid="root">
  <div data-cy="hero" class="hero">Hello</div>
  <script>
    const tpl = '<div data-testid="inside-string">x</div>'
  </script>
</main>
`

    const result = stripAttrs(input, 'index.html', options)

    expect(result.code).toContain(
      '<!-- <div data-testid="in-comment"></div> -->',
    )
    expect(result.code).toContain(
      'const tpl = \'<div data-testid="inside-string">x</div>\'',
    )
    expect(result.code).toContain('<div class="hero">Hello</div>')
    expect(result.code).not.toContain('data-testid="root"')
    expect(result.code).not.toContain('data-cy="hero"')
  })

  it('requires a complete raw-text closing tag name', () => {
    const options = resolveOptions({})
    const input = `<script>
const example = '</scripture><div data-testid="keep-string"></div>'
</script>
<main data-testid="drop"></main>`

    const result = stripAttrs(input, 'raw-text.html', options)

    expect(result.code).toContain(
      `'</scripture><div data-testid="keep-string"></div>'`,
    )
    expect(result.code).toContain('<main></main>')
  })

  it('keeps source offsets across raw-text blocks containing İ', () => {
    const script = `<script>const tpl = 'İ</ſcript><b data-testid="keep"></b>'</ScRiPt>`
    const style = `<style>/* İ<i data-testid="keep"></i> */</STYLE >`
    const input = `İ ${script}<div data-testid="first">İ</div>${style}<p data-testid="last">İ</p>`

    const result = stripAttrs(input, 'unicode.html', resolveOptions({}))

    expect(result.code).toBe(`İ ${script}<div>İ</div>${style}<p>İ</p>`)
  })

  it('recognizes HTML tags immediately after Unicode text', () => {
    const script = `<script>const tpl = '<b data-testid="keep"></b>'</script>`
    const input = `İ${script}İ<p data-testid="drop"></p>`

    expect(stripAttrs(input, 'unicode.html', resolveOptions({})).code).toBe(
      `İ${script}İ<p></p>`,
    )
  })

  it('preserves unterminated comments and raw-text blocks', () => {
    const options = resolveOptions({})
    const comment = '<!-- <span>still commented <div data-testid="keep"></div>'
    const script = '<script>const example = \'<div data-testid="keep"></div>\''

    expect(stripAttrs(comment, 'comment.html', options)).toMatchObject({
      changed: false,
      code: comment,
    })
    expect(stripAttrs(script, 'script.html', options)).toMatchObject({
      changed: false,
      code: script,
    })
  })

  it('preserves HTML text-only element contents', () => {
    const options = resolveOptions({})
    const input =
      '<textarea><div data-testid="keep-textarea"></div></textarea><title><span data-cy="keep-title"></span></title><main data-testid="drop"></main>'

    const result = stripAttrs(input, 'text-elements.html', options)

    expect(result.code).toBe(
      '<textarea><div data-testid="keep-textarea"></div></textarea><title><span data-cy="keep-title"></span></title><main></main>',
    )
  })

  it('preserves CDATA contents', () => {
    const options = resolveOptions({})
    const input =
      '<svg><![CDATA[<div data-testid="keep"></div><span data-cy="keep"></span>]]></svg><main data-testid="drop"></main>'

    const result = stripAttrs(input, 'cdata.html', options)

    expect(result.code).toBe(
      '<svg><![CDATA[<div data-testid="keep"></div><span data-cy="keep"></span>]]></svg><main></main>',
    )
  })

  registerOptionMatrixTests('html', 'html', {
    attrsInput:
      '<div data-qa="x" data-e2e-id="abc" data-testid="keep" data-cy="keep"></div>',
    keepAttrsInput:
      '<div data-testid="drop" data-cy="keep" data-qa="keep"></div>',
    keepValuesInput:
      '<a data-testid="keep-me"></a><b data-cy="stable:42"></b><c data-cy="drop"></c>',
    ignoreTagsInput:
      '<section data-testid="a"></section><UiCard data-cy="b"></UiCard><div data-testid="c"></div>',
    caseSensitiveInput: '<div DATA-CY="UP" data-cy="down"></div>',
  })
})
