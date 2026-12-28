import type { AttrPattern } from '../types'

/**
 * Vue binding directive before a static argument.
 */
const V_BIND_PREFIX = 'v-bind:'

/**
 * Svelte binding directive before a property name.
 */
const BIND_PREFIX = 'bind:'

/**
 * Vue shorthand for `v-bind:`.
 */
const COLON_PREFIX = ':'

/**
 * Offset of the argument after `v-bind:`.
 */
const V_BIND_PREFIX_LEN = V_BIND_PREFIX.length

/**
 * Offset of the property after `bind:`.
 */
const BIND_PREFIX_LEN = BIND_PREFIX.length

/**
 * Offset of the argument after the Vue shorthand colon.
 */
const COLON_PREFIX_LEN = COLON_PREFIX.length

/**
 * Reports whether a character can continue a JavaScript identifier.
 *
 * @param char - Character to inspect.
 * @returns Whether the character is identifier-like.
 */
export function isIdentifierChar(char: string | undefined): boolean {
  return (
    char !== undefined
    && (/\p{ID_Continue}|\$/u.test(char)
      || char === '\u{200C}'
      || char === '\u{200D}')
  )
}

/**
 * Reports whether a character can start a JSX tag name.
 *
 * @param char - Character to inspect.
 * @returns Whether the character can start a tag name.
 */
export function isTagNameStartChar(char: string | undefined): boolean {
  return char !== undefined && /[\p{ID_Start}_$]/u.test(char)
}

/**
 * Reports whether a character can continue a template tag name.
 *
 * @param char - Character to inspect.
 * @returns Whether the character can continue a tag name.
 */
export function isTagNameChar(char: string | undefined): boolean {
  return isIdentifierChar(char) || (char !== undefined && /[:.-]/u.test(char))
}

/**
 * Normalizes framework-specific binding prefixes to a plain attribute name.
 *
 * @param name - Raw attribute name from source code.
 * @returns Normalized attribute name.
 */
export function normalizeAttrName(name: string): string {
  if (name.startsWith(V_BIND_PREFIX)) {
    return name.slice(V_BIND_PREFIX_LEN)
  }

  if (name.startsWith(BIND_PREFIX)) {
    return name.slice(BIND_PREFIX_LEN)
  }

  if (name.startsWith(COLON_PREFIX)) {
    return name.slice(COLON_PREFIX_LEN)
  }

  return name
}

/**
 * Tests whether a value matches a configured string or regular expression.
 *
 * @param value - Input value to test.
 * @param pattern - Matcher pattern.
 * @param caseSensitive - Whether matching should be case-sensitive.
 * @returns Whether the value matches the pattern.
 */
export function matchesPattern(
  value: string,
  pattern: AttrPattern,
  caseSensitive: boolean,
): boolean {
  if (typeof pattern === 'string') {
    return caseSensitive
      ? value === pattern
      : value.toLowerCase() === pattern.toLowerCase()
  }

  // Ignore stateful flags so each match is independent of lastIndex.
  const stableFlags = pattern.flags.replaceAll(/[gy]/gu, '')
  const flags =
    caseSensitive || stableFlags.includes('i') ? stableFlags : `${stableFlags}i`

  return new RegExp(pattern.source, flags).test(value)
}

/**
 * Parses and returns the lowercase tag name from a tag literal.
 *
 * @param tag - Full tag literal, including angle brackets.
 * @returns Lowercase tag name or `undefined` when parsing fails.
 */
export function getTagName(tag: string): string | undefined {
  let i = 1

  while (i < tag.length && /\s/u.test(tag[i])) {
    i += 1
  }

  if (tag[i] === '/') {
    i += 1
  }

  const start = i

  while (i < tag.length && isTagNameChar(tag[i])) {
    i += 1
  }

  if (start === i) {
    return undefined
  }

  return tag.slice(start, i).toLowerCase()
}
