import type { FilterPattern, SourceMapCompact } from 'unplugin'

/**
 * Active quote delimiter, or `''` outside a quoted string.
 */
export type QuoteChar = '"' | "'" | '`' | ''

/**
 * Result of transforming a module or a nested expression.
 */
export interface StripResult {
  /**
   * Transformed source code.
   */
  code: string

  /**
   * Whether the source code changed.
   */
  changed: boolean

  /**
   * Source map generated only when the source changes.
   */
  map?: SourceMapCompact
}

/**
 * Callback context for selective keep rules.
 */
export interface RemoveAttrContext {
  /**
   * Current module id.
   */
  id: string

  /**
   * Attribute name without a leading `v-bind:`, `bind:`, or `:`.
   */
  attrName: string

  /**
   * Value without surrounding quotes or braces, or `undefined` when absent.
   * Braced expressions are trimmed and left unevaluated.
   */
  attrValue: string | undefined
}

/**
 * Exact string or regular expression matched against a name or value.
 */
export type AttrPattern = string | RegExp

/**
 * Name pattern or callback that returns `true` to keep a matched attribute.
 */
export type KeepRule = AttrPattern | ((ctx: RemoveAttrContext) => boolean)

/**
 * Plugin options.
 */
export interface Options {
  /**
   * Transform phase order.
   * @default `'pre'`
   */
  enforce?: 'post' | 'pre'

  /**
   * Excluded file filters.
   * @default `[/\.d\.ts$/u]`
   */
  exclude?: FilterPattern

  /**
   * Included file filters.
   * @default `[/\.(?:[cm]?[jt]sx|vue|svelte|html|astro|mdx)$/iu]`
   */
  include?: FilterPattern

  /**
   * Attribute names or patterns to remove.
   * @default `['data-testid', 'data-cy']`
   */
  attrs?: AttrPattern[]

  /**
   * Keep rules applied only to attributes matched by `attrs`.
   * @default `[]`
   */
  keepAttrs?: KeepRule[]

  /**
   * Attribute value patterns that should be kept.
   * @default `[]`
   */
  keepValues?: AttrPattern[]

  /**
   * Skip attributes on matching tags while still scanning their children.
   * @default `['template']`
   */
  ignoreTagNames?: AttrPattern[]

  /**
   * Match names and values case-sensitively. Regular expressions with
   * an explicit `i` flag remain case-insensitive.
   * @default `false`
   */
  caseSensitive?: boolean

  /**
   * Reserved project root option.
   *
   * @default `process.cwd()`
   * @deprecated This option has no effect and will be removed in a future release.
   */
  root?: string
}

/**
 * Resolved options with defaults applied.
 */
export type OptionsResolved = Required<Options>
