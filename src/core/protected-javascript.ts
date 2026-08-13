import type { QuoteChar } from '../types'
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
 * Reports whether a character can be part of a JavaScript identifier.
 *
 * @param char Character to inspect.
 * @returns Whether the character is identifier-like.
 */
function isWordChar(char: string | undefined): boolean {
  return !!char && /[\w$]/u.test(char)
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
  if (!/[A-Za-z/>]/u.test(next || '')) {
    return false
  }

  if (jsxDepth > 0 || !isWordChar(code[start - 1])) {
    return true
  }

  let wordStart = start - 1
  while (wordStart >= 0 && isWordChar(code[wordStart])) {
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

/**
 * Distinguishes a TypeScript generic parameter list from a JSX tag.
 *
 * @param code Full source text.
 * @param tag Candidate tag text.
 * @param tagEnd Index immediately after the candidate.
 * @returns Whether the candidate is a generic parameter list.
 */
function isGenericParameterTag(
  code: string,
  tag: string,
  tagEnd: number,
): boolean {
  let nextIndex = tagEnd
  while (nextIndex < code.length && /\s/u.test(code[nextIndex])) {
    nextIndex += 1
  }

  if (code[nextIndex] !== '(') {
    return false
  }

  const parameters = tag.slice(1, -1).trim()
  return (
    parameters.endsWith(',') ||
    /\bextends\b/u.test(parameters) ||
    /^[A-Z]$/u.test(parameters)
  )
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
          jsxDepth === 0 && isGenericParameterTag(code, tag, tagEnd)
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
      const tokenEnd = readJavaScriptTokenEnd(code, i)
      if (tokenEnd !== undefined && tokenEnd > i + 1) {
        ranges.push({ end: tokenEnd, start: i })
        nextIndex = tokenEnd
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
