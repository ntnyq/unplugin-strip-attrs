/**
 * This entry file is for Bun plugin.
 *
 * @module
 */

import { StripAttrs } from '.'

/**
 * Bun plugin
 *
 * @example
 *
 * ```typescript
 * // build.ts
 * import StripAttrs from 'unplugin-strip-attrs/bun'
 *
 * await Bun.build({
 *   entrypoints: ['./src/index.tsx'],
 *   outdir: './dist',
 *   plugins: [StripAttrs()],
 * })
 * ```
 */
const bun: typeof StripAttrs.bun = StripAttrs.bun

export default bun
export { bun as 'module.exports' }
