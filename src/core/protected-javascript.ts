import type { QuoteChar } from '../types'
import { isIdentifierChar, isTagNameStartChar } from './pattern'
import { isGenericParameterTag } from './typescript'
import { readBracedEnd, readJavaScriptTokenEnd } from './value'

export interface SourceRange {
  end: number
  start: number
}

/**
 * Removes query and hash suffixes from a module id.
 *
 * @param id Module id to normalize.
 * @returns Module id without query or hash suffixes.
 */
function getCleanId(id: string): string {
  const [cleanId] = id.split(/[?#]/u, 1)
  return cleanId
}

/**
 * Heuristically determines whether a less-than sign starts JSX.
 *
 * @param code Full source text.
 * @param start Index of the less-than sign.
 * @param jsxDepth Current JSX nesting depth.
 * @returns Whether the position likely starts a JSX tag.
 */
function isPossibleJsxStart(
  code: string,
  start: number,
  jsxDepth: number,
): boolean {
  const next = code[start + 1]
  if (!isTagNameStartChar(next) && next !== '/' && next !== '>') {
    return false
  }

  if (jsxDepth > 0 || !isIdentifierChar(code[start - 1])) {
    return true
  }

  let wordStart = start - 1
  while (wordStart >= 0 && isIdentifierChar(code[wordStart])) {
    wordStart -= 1
  }

  const previousWord = code.slice(wordStart + 1, start)
  return previousWord === 'return' || previousWord === 'yield'
}

/**
 * Finds the end of a JSX tag while respecting quoted and braced values.
 *
 * @param code Full source text.
 * @param start Index of the opening less-than sign.
 * @param limit Exclusive scan boundary.
 * @returns Index after the closing greater-than sign, or the fallback cursor.
 */
function readJsxTagEnd(code: string, start: number, limit: number): number {
  let i = start + 1
  let quote: QuoteChar = ''
  let escaped = false

  while (i < limit) {
    const ch = code[i]
    let nextIndex = i + 1

    if (quote) {
      if (!escaped && ch === quote) {
        quote = ''
      }
      escaped = !escaped && ch === '\\'
    } else if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch
      escaped = false
    } else if (ch === '{') {
      nextIndex = readBracedEnd(code, i)
    } else if (ch === '>') {
      return i + 1
    }

    i = nextIndex
  }

  return start + 1
}

/**
 * Computes how a JSX tag changes the current nesting depth.
 *
 * @param tag Complete JSX tag text.
 * @returns Depth delta for an opening, closing, or self-closing tag.
 */
function getJsxDepthDelta(tag: string): number {
  if (/^<\s*\//u.test(tag)) {
    return -1
  }

  if (/^<\s*!/u.test(tag) || /\/\s*>$/u.test(tag)) {
    return 0
  }

  return 1
}

interface TemplateProtectedResult {
  end: number
  ranges: SourceRange[]
}

interface TemplateProtectedContext {
  code: string
  collectProtectedRanges: (
    code: string,
    start: number,
    limit: number,
  ) => SourceRange[]
  limit: number
  start: number
}

/**
 * Collects protected quasi ranges while leaving template substitutions scannable.
 *
 * @param context Template scan context.
 * @returns Template end and protected quasi ranges.
 */
function getTemplateProtectedRanges(
  context: TemplateProtectedContext,
): TemplateProtectedResult {
  const { code, collectProtectedRanges, limit, start } = context
  const ranges: SourceRange[] = []
  let protectedStart = start
  let i = start + 1
  let escaped = false

  while (i < limit) {
    const ch = code[i]
    if (escaped) {
      escaped = false
      i += 1
    } else if (ch === '\\') {
      escaped = true
      i += 1
    } else if (ch === '`') {
      ranges.push({ end: i + 1, start: protectedStart })
      return { end: i + 1, ranges }
    } else if (ch === '$' && code[i + 1] === '{') {
      ranges.push({ end: i + 2, start: protectedStart })
      const expressionEnd = Math.min(readBracedEnd(code, i + 1), limit)
      const hasClosingBrace = code[expressionEnd - 1] === '}'
      ranges.push(
        ...collectProtectedRanges(
          code,
          i + 2,
          hasClosingBrace ? expressionEnd - 1 : expressionEnd,
        ),
      )

      if (!hasClosingBrace) {
        return { end: expressionEnd, ranges }
      }

      protectedStart = expressionEnd - 1
      i = expressionEnd
    } else {
      i += 1
    }
  }

  ranges.push({ end: limit, start: protectedStart })
  return { end: limit, ranges }
}

/**
 * Collects JavaScript lexical ranges that must not be treated as markup.
 *
 * @param code Full source text.
 * @param start Inclusive scan start.
 * @param limit Exclusive scan boundary.
 * @returns Protected string, comment, and regular-expression ranges.
 */
export function getJavaScriptProtectedRanges(
  code: string,
  start = 0,
  limit = code.length,
): SourceRange[] {
  const ranges: SourceRange[] = []
  let i = start
  let jsxDepth = 0

  while (i < limit) {
    const ch = code[i]
    let nextIndex = i + 1

    if (ch === '<' && isPossibleJsxStart(code, i, jsxDepth)) {
      const tagEnd = readJsxTagEnd(code, i, limit)
      if (tagEnd > i + 1) {
        const tag = code.slice(i, tagEnd)
        const depthDelta =
          jsxDepth === 0 && isGenericParameterTag(code, tagEnd)
            ? 0
            : getJsxDepthDelta(tag)
        jsxDepth = Math.max(0, jsxDepth + depthDelta)
        nextIndex = tagEnd
      }
    } else if (jsxDepth > 0) {
      if (ch === '{') {
        const expressionEnd = readBracedEnd(code, i)
        ranges.push(
          ...getJavaScriptProtectedRanges(
            code,
            i + 1,
            Math.min(expressionEnd - 1, limit),
          ),
        )
        nextIndex = expressionEnd
      }
    } else {
      if (ch === '`') {
        const template = getTemplateProtectedRanges({
          code,
          collectProtectedRanges: getJavaScriptProtectedRanges,
          limit,
          start: i,
        })
        ranges.push(...template.ranges)
        nextIndex = template.end
      } else {
        const tokenEnd = readJavaScriptTokenEnd(code, i)
        if (tokenEnd !== undefined && tokenEnd > i + 1) {
          ranges.push({ end: tokenEnd, start: i })
          nextIndex = tokenEnd
        }
      }
    }

    i = nextIndex
  }

  return ranges
}

/**
 * Reports whether a module id represents JSX or TSX source.
 *
 * @param id Module id to inspect.
 * @returns Whether the clean module id has a JSX-capable extension.
 */
export function isJsxModule(id: string): boolean {
  return /\.[cm]?[jt]sx$/iu.test(getCleanId(id))
}
