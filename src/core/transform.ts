import MagicString from 'magic-string'
import type { OptionsResolved, QuoteChar, StripResult } from '../types'
import { getTagName } from './pattern'
import { getProtectedRanges, isJsxModule } from './protected'
import { cleanTag } from './tag'
import { readBracedEnd } from './value'

const COMMENT_OPEN = '<!--'
const COMMENT_CLOSE = '-->'

/**
 * Reports whether the character is part of an identifier.
 *
 * @param char Character to inspect.
 * @returns Whether the character is identifier-like.
 */
function isWordChar(char: string | undefined): boolean {
  return !!char && /[\w$]/u.test(char)
}

/**
 * Heuristic check for whether `<` likely starts a real tag.
 *
 * @param code Full source text.
 * @param start Index of `<`.
 * @param isJsx Whether the source module uses JSX syntax.
 * @returns Whether this looks like a tag start.
 */
function isLikelyTagStart(
  code: string,
  start: number,
  isJsx: boolean,
): boolean {
  const prev = code[start - 1]
  const next = code[start + 1]
  const possibleTag = /[A-Za-z!/]/u.test(next || '')
  if (!possibleTag || !isWordChar(prev)) {
    return possibleTag
  }

  if (!isJsx) {
    return false
  }

  let wordStart = start - 1
  while (wordStart >= 0 && isWordChar(code[wordStart])) {
    wordStart -= 1
  }

  const previousWord = code.slice(wordStart + 1, start)
  return previousWord === 'return' || previousWord === 'yield'
}

/**
 * Reads HTML comment boundary and returns the closing index if found.
 *
 * @param code Full source text.
 * @param start Index of potential comment start.
 * @returns Closing comment start index or `-1`.
 */
function readCommentEnd(code: string, start: number): number {
  if (!code.startsWith(COMMENT_OPEN, start)) {
    return -1
  }
  return code.indexOf(COMMENT_CLOSE, start + COMMENT_OPEN.length)
}

/**
 * Determines if a parsed tag is an opening `script` or `style` tag.
 *
 * @param tag Full tag literal.
 * @param tagName Parsed tag name.
 * @returns Whether the tag opens a raw-text block.
 */
function isRawTextOpenTag(tag: string, tagName: string | undefined): boolean {
  if (!tagName || (tagName !== 'script' && tagName !== 'style')) {
    return false
  }

  const isClosingTag = /^<\s*\//u.test(tag)
  const isSelfClosing = /\/\s*>$/u.test(tag)
  return !isClosingTag && !isSelfClosing
}

/**
 * Finds the matching raw-text closing tag index.
 *
 * @param code Full source text.
 * @param from Start index for searching.
 * @param tagName Tag name to close.
 * @returns Closing tag start index or `-1`.
 */
function findRawTextCloseStart(
  code: string,
  from: number,
  tagName: string,
): number {
  const lower = code.toLowerCase()
  const closePrefix = `</${tagName}`
  let searchStart = from

  while (searchStart < code.length) {
    const closeStart = lower.indexOf(closePrefix, searchStart)
    if (closeStart === -1) {
      return -1
    }

    const boundary = code[closeStart + closePrefix.length]
    if (boundary === '>' || boundary === '/' || /\s/u.test(boundary || '')) {
      return closeStart
    }

    searchStart = closeStart + closePrefix.length
  }

  return -1
}

/**
 * Advances index after handling raw text content inside `script`/`style` tags.
 *
 * @param code Full source text.
 * @param end End index of current opening tag.
 * @param tag Full tag literal.
 * @returns Next source cursor.
 */
function getNextIndexAfterRawText(
  code: string,
  end: number,
  tag: string,
): number {
  const tagName = getTagName(tag)
  if (!tagName || !isRawTextOpenTag(tag, tagName)) {
    return end + 1
  }

  const closeStart = findRawTextCloseStart(code, end + 1, tagName)
  if (closeStart === -1) {
    return code.length
  }

  return closeStart
}

/**
 * Finds the end index of a tag while respecting quotes and braces.
 *
 * @param code Full source text.
 * @param start Index of opening `<`.
 * @returns Index of closing `>` or `-1` when not found.
 */
function findTagEnd(code: string, start: number): number {
  let end = start + 1
  let quote: QuoteChar = ''
  let escaped = false

  while (end < code.length) {
    const ch = code[end]
    let nextEnd = end + 1

    if (quote) {
      if (!escaped && ch === quote) {
        quote = ''
      }
      escaped = !escaped && ch === '\\'
    } else if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch
      escaped = false
    } else if (ch === '{') {
      nextEnd = readBracedEnd(code, end)
    } else {
      if (ch === '>') {
        return end
      }
    }

    end = nextEnd
  }

  return -1
}

interface TagTransformResult {
  changed: boolean
  nextIndex: number
}

interface TagTransformContext {
  transformed: MagicString
  code: string
  start: number
  id: string
  options: OptionsResolved
}

/**
 * Transforms a tag at the requested source position.
 *
 * @param context Tag transformation state and resolved options.
 * @returns Whether the tag changed and the next source cursor.
 */
function transformTagAt(context: TagTransformContext): TagTransformResult {
  const { code, id, options, start, transformed } = context
  const end = findTagEnd(code, start)
  if (end === -1) {
    return { changed: false, nextIndex: code.length }
  }

  const tag = code.slice(start, end + 1)
  const cleaned = cleanTag(tag, id, options)
  for (const range of cleaned.removedRanges) {
    transformed.remove(start + range.start, start + range.end)
  }

  return {
    changed: cleaned.changed,
    nextIndex: getNextIndexAfterRawText(code, end, tag),
  }
}

/**
 * Strips configured attributes from tag-like syntaxes in supported template files.
 *
 * @param code Module source code.
 * @param id Module id.
 * @param options Resolved plugin options.
 * @returns Transformed source and changed marker.
 */
export function stripAttrs(
  code: string,
  id: string,
  options: OptionsResolved,
): StripResult {
  const transformed = new MagicString(code)
  let i = 0
  let changed = false
  let protectedRangeIndex = 0
  const isJsx = isJsxModule(id)
  const protectedRanges = getProtectedRanges(code, id)

  while (i < code.length) {
    const start = code.indexOf('<', i)

    if (start === -1) {
      break
    }

    while (
      protectedRangeIndex < protectedRanges.length &&
      protectedRanges[protectedRangeIndex].end <= start
    ) {
      protectedRangeIndex += 1
    }

    const protectedRange = protectedRanges[protectedRangeIndex]
    if (
      protectedRange &&
      protectedRange.start <= start &&
      start < protectedRange.end
    ) {
      i = protectedRange.end
    } else {
      const isComment = code.startsWith(COMMENT_OPEN, start)
      if (isComment) {
        const commentEnd = readCommentEnd(code, start)
        i = commentEnd === -1 ? code.length : commentEnd + COMMENT_CLOSE.length
      } else {
        const likelyTagStart = isLikelyTagStart(code, start, isJsx)
        if (likelyTagStart) {
          const result = transformTagAt({
            code,
            id,
            options,
            start,
            transformed,
          })

          changed ||= result.changed
          i = result.nextIndex
        } else {
          i = start + 1
        }
      }
    }
  }

  if (!changed) {
    return { code, changed: false }
  }

  return {
    changed: true,
    code: transformed.toString(),
    map: transformed.generateMap({
      hires: true,
      includeContent: true,
      source: id,
    }),
  }
}
