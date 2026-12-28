/**
 * This entry file is for unloader plugin.
 *
 * @module
 */

import { StripAttrs } from '.'

/**
 * unloader plugin
 *
 * @example
 *
 * ```typescript
 * // unloader.config.ts
 * import { defineConfig } from 'unloader'
 * import StripAttrs from 'unplugin-strip-attrs/unloader'
 *
 * export default defineConfig({
 *   plugins: [StripAttrs()],
 * })
 * ```
 */
const unloader: typeof StripAttrs.unloader = StripAttrs.unloader

export default unloader
export { unloader as 'module.exports' }
