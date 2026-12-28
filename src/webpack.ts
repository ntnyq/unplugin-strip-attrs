/**
 * This entry file is for webpack plugin.
 *
 * @module
 */

import { StripAttrs } from '.'

/**
 * Webpack plugin
 *
 * @example
 *
 * ```typescript
 * // webpack.config.js
 * import StripAttrs from 'unplugin-strip-attrs/webpack'
 *
 * export default {
 *   plugins: [StripAttrs()],
 * }
 * ```
 */
const webpack: typeof StripAttrs.webpack = StripAttrs.webpack

export default webpack
export { webpack as 'module.exports' }
