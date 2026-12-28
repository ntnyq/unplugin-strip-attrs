import process from 'node:process'
import type { Options, OptionsResolved } from '../types'

/**
 * Applies the default file filter while preserving explicit empty arrays.
 *
 * @param filter - User-supplied include or exclude pattern.
 * @param fallback - Patterns used for a missing filter or an empty string.
 * @returns The configured filter or its fallback.
 */
function resolveFilter(filter: Options['include'], fallback: RegExp[]) {
  return filter === '' ? fallback : (filter ?? fallback)
}

/**
 * Resolves user options to a fully-populated options object.
 *
 * @param options - Raw plugin options from user configuration.
 * @returns Options object with defaults applied.
 */
export function resolveOptions(options: Options): OptionsResolved {
  // oxlint-disable-next-line typescript/no-deprecated -- Preserve root for existing callers.
  const root = options.root ?? ''

  return {
    include: resolveFilter(options.include, [
      /\.(?:[cm]?[jt]sx|vue|svelte|html|astro|mdx)$/iu,
    ]),
    exclude: resolveFilter(options.exclude, [/\.d\.ts$/u]),
    enforce: options.enforce ?? 'pre',
    attrs: options.attrs ?? ['data-testid', 'data-cy'],
    keepAttrs: options.keepAttrs ?? [],
    keepValues: options.keepValues ?? [],
    ignoreTagNames: options.ignoreTagNames ?? ['template'],
    caseSensitive: options.caseSensitive ?? false,
    // oxlint-disable-next-line typescript/no-deprecated -- Preserve root for existing callers.
    root: root || process.cwd(),
  }
}
