import { createUnplugin } from 'unplugin'
import type { UnpluginInstance } from 'unplugin'
import { createFilter } from 'unplugin-utils'
import { resolveOptions } from './core/options'
import { stripAttrs } from './core/transform'
import type { Options } from './types'

/**
 * Universal unplugin instance that strips configured test attributes.
 *
 * @example
 *
 * ```typescript
 * import { StripAttrs } from 'unplugin-strip-attrs'
 *
 * // Remove only data-cy attributes in Vite.
 * export default { plugins: [StripAttrs.vite({ attrs: ['data-cy'] })] }
 * ```
 */
export const StripAttrs: UnpluginInstance<Options | undefined, false> =
  createUnplugin((rawOptions = {}) => {
    const options = resolveOptions(rawOptions)
    const isIncluded = createFilter(options.include, options.exclude)

    return {
      name: 'unplugin-strip-attrs',
      enforce: options.enforce,

      vite: {
        /**
         * Removes configured attributes from Vite HTML entry files.
         *
         * @param html - HTML source text.
         * @param ctx - Vite HTML transformation context.
         * @returns Transformed HTML, or `undefined` when unchanged or excluded.
         */
        transformIndexHtml(html, ctx) {
          const id = ctx.filename || ctx.path || 'index.html'

          if (!isIncluded(id)) {
            return undefined
          }

          const result = stripAttrs(html, id, options)

          return result.changed ? result.code : undefined
        },
      },

      transform: {
        filter: {
          id: {
            include: options.include,
            exclude: options.exclude,
          },
        },

        /**
         * Removes matching attributes from the current module code.
         *
         * @param code - Module source code.
         * @param id - Module id.
         * @returns Transformed result or `undefined` when unchanged.
         */
        handler(code, id) {
          const result = stripAttrs(code, id, options)

          if (!result.changed) {
            return undefined
          }

          return {
            code: result.code,
            map: result.map,
          }
        },
      },
    }
  })

export type * from './types'
