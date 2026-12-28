import { MagicString } from 'magic-string'
import type { OptionsResolved, StripResult } from '../types'
import { isIdentifierChar, isTagNameStartChar } from './pattern'
import {
  createRangeScanner,
  getProtectedRanges,
  isJsxModule,
} from './protected'
import { getNextIndexAfterRawText, isHtmlModule } from './raw-text'
import { cleanTag } from './tag'
import { findTagEnd } from './value'

/**
 * Opening delimiter of an HTML comment.
 */
const COMMENT_OPEN = '<!--'

/**
 * Closing delimiter of an HTML comment.
 */
const COMMENT_CLOSE = '-->'

/**
 * Opening delimiter of a CDATA section.
 */
const CDATA_OPEN = '<![CDATA['

/**
 * Closing delimiter of a CDATA section.
 */
const CDATA_CLOSE = ']]>'

/**
 * Heuristic check for whether `<` likely starts a real tag.
 *
 * @param code - Full source text.
 * @param start - Index of `<`.
 * @param isJsx - Whether the source module uses JSX syntax.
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
 * Skips an HTML comment or CDATA section, including its delimiters.
 *
 * @param code - Source containing the candidate opening delimiter.
 * @param start - Index of the opening `<`.
 * @returns Offset after the section, the source length for an unclosed
 * section, or `undefined` if neither delimiter matches.
 */
function getMarkupEnd(code: string, start: number): number | undefined {
  if (code.startsWith(COMMENT_OPEN, start)) {
    const end = code.indexOf(COMMENT_CLOSE, start + COMMENT_OPEN.length)

    return end === -1 ? code.length : end + COMMENT_CLOSE.length
  }

  if (code.startsWith(CDATA_OPEN, start)) {
    const end = code.indexOf(CDATA_CLOSE, start + CDATA_OPEN.length)

    return end === -1 ? code.length : end + CDATA_CLOSE.length
  }

  return undefined
}

/**
 * Outcome of scanning a tag and its retained expressions.
 */
interface TagTransformResult {
  /**
   * Whether the tag or a nested expression changed.
   */
  changed: boolean

  /**
   * Offset where the outer markup scan resumes.
   */
  nextIndex: number
}

/**
 * Source and edit state for a single tag transformation.
 */
interface TagTransformContext {
  /**
   * Edit buffer indexed by offsets in the original source.
   */
  transformed: MagicString

  /**
   * Recursively strips attributes from nested markup.
   *
   * @param expression - Retained expression including its braces.
   * @returns Transformation result for the expression alone.
   */
  transformExpression: (expression: string) => StripResult

  /**
   * Original source for the current scan.
   */
  code: string

  /**
   * Index of the opening `<` in the source.
   */
  start: number

  /**
   * Module id passed to keep rules and the raw-text scanner.
   */
  id: string

  /**
   * Resolved matching and preservation rules.
   */
  options: OptionsResolved
}

/**
 * Transforms a tag at the requested source position.
 *
 * @param context - Tag transformation state and resolved options.
 * @returns Whether the tag changed and the next source cursor.
 */
function transformTagAt(context: TagTransformContext): TagTransformResult {
  const { code, id, options, start, transformed, transformExpression } = context
  const end = findTagEnd(code, start)

  if (end === -1) {
    return {
      changed: false,
      nextIndex: code.length,
    }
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
 * @param code - Module source code.
 * @param id - Module id.
 * @param options - Resolved plugin options.
 * @returns Original source if unchanged, otherwise edited code and its map.
 */
export function stripAttrs(
  code: string,
  id: string,
  options: OptionsResolved,
): StripResult {
  const transformed = new MagicString(code)
  let i = 0
  let changed = false
  const isHtml = isHtmlModule(id)
  const isJsx = isJsxModule(id)
  const getProtectedEnd = createRangeScanner(getProtectedRanges(code, id))

  while (i < code.length) {
    const start = code.indexOf('<', i)

    if (start === -1) {
      break
    }

    const skippedEnd = getProtectedEnd(start) ?? getMarkupEnd(code, start)

    if (skippedEnd !== undefined) {
      i = skippedEnd
    } else {
      const likelyTagStart =
        (isHtml && isTagNameStartChar(code[start + 1]))
        || isLikelyTagStart(code, start, isJsx)

      if (likelyTagStart) {
        const result = transformTagAt({
          code,
          id,
          options,
          start,
          transformed,
          transformExpression(expression) {
            return stripAttrs(expression, id, options)
          },
        })

        changed ||= result.changed
        i = result.nextIndex
      } else {
        i = start + 1
      }
    }
  }

  if (!changed) {
    return {
      code,
      changed: false,
    }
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
