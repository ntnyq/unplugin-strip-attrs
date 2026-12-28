import MagicString from 'magic-string'
import type { OptionsResolved, QuoteChar, StripResult } from '../types'
import { isIdentifierChar, isTagNameStartChar } from './pattern'
import { getProtectedRanges, isJsxModule } from './protected'
import { getNextIndexAfterRawText, isHtmlModule } from './raw-text'
import { cleanTag } from './tag'
import { readBracedEnd } from './value'

const COMMENT_OPEN = '<!--'
const COMMENT_CLOSE = '-->'
const CDATA_OPEN = '<![CDATA['
const CDATA_CLOSE = ']]>'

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
  const possibleTag = isTagNameStartChar(next) || next === '!' || next === '/'
  if (!possibleTag || !isIdentifierChar(prev)) {
    return possibleTag
  }

  if (!isJsx) {
    return false
  }

  let wordStart = start - 1
  while (wordStart >= 0 && isIdentifierChar(code[wordStart])) {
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
  transformExpression: (expression: string) => StripResult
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
  const { code, id, options, start, transformed, transformExpression } = context
  const end = findTagEnd(code, start)
  if (end === -1) {
    return { changed: false, nextIndex: code.length }
  }

  const tag = code.slice(start, end + 1)
  const cleaned = cleanTag(tag, id, options)
  for (const range of cleaned.removedRanges) {
    transformed.remove(start + range.start, start + range.end)
  }

  let { changed } = cleaned
  for (const range of cleaned.expressionRanges) {
    const expressionStart = start + range.start
    const expressionEnd = start + range.end
    const expression = code.slice(expressionStart, expressionEnd)
    const nested = transformExpression(expression)
    if (nested.changed) {
      transformed.overwrite(expressionStart, expressionEnd, nested.code)
      changed = true
    }
  }

  return {
    changed,
    nextIndex: getNextIndexAfterRawText({ code, end, id, tag }),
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
  const isHtml = isHtmlModule(id)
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
    } else if (code.startsWith(COMMENT_OPEN, start)) {
      const commentEnd = readCommentEnd(code, start)
      i = commentEnd === -1 ? code.length : commentEnd + COMMENT_CLOSE.length
    } else if (code.startsWith(CDATA_OPEN, start)) {
      const cdataEnd = code.indexOf(CDATA_CLOSE, start + CDATA_OPEN.length)
      i = cdataEnd === -1 ? code.length : cdataEnd + CDATA_CLOSE.length
    } else {
      const likelyTagStart =
        (isHtml && isTagNameStartChar(code[start + 1])) ||
        isLikelyTagStart(code, start, isJsx)
      if (likelyTagStart) {
        const result = transformTagAt({
          code,
          id,
          options,
          start,
          transformed,
          transformExpression: expression =>
            stripAttrs(expression, id, options),
        })

        changed ||= result.changed
        i = result.nextIndex
      } else {
        i = start + 1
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
