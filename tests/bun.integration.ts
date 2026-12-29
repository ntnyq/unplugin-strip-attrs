import assert from 'node:assert/strict'
import stripAttrs from 'unplugin-strip-attrs/bun'

const result = await Bun.build({
  entrypoints: ['./tests/fixtures/button.jsx'],
  external: ['react/jsx-runtime'],
  plugins: [stripAttrs()],
})

assert.equal(result.success, true)
const output = await result.outputs[0].text()

assert.doesNotMatch(output, /data-testid|remove-me/u)
assert.match(output, /keep-me/u)
