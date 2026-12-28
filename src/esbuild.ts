/**
 * This entry file is for esbuild plugin. Requires esbuild >= 0.15
 *
 * @module
 */

import { StripAttrs } from '.'

/**
 * Esbuild plugin
 *
 * @example
 *
 * ```typescript
 * // esbuild.config.js
 * import { build } from 'esbuild'
 * import StripAttrs from 'unplugin-strip-attrs/esbuild'
 *
 * await build({
 *   entryPoints: ['src/index.jsx'],
 *   bundle: true,
 *   outfile: 'dist/index.js',
 *   plugins: [StripAttrs()],
 * })
 * ```
 */
const esbuild: typeof StripAttrs.esbuild = StripAttrs.esbuild

export default esbuild
export { esbuild as 'module.exports' }
