import { isIdentifierChar, isTagNameStartChar } from './pattern'
import { isGenericParameterTag } from './typescript'
import { findTagEnd, readBracedEnd, readJavaScriptTokenEnd } from './value'

/**
 * Half-open range of source text to skip when looking for markup.
 */
export interface SourceRange {
  /**
   * Exclusive end offset in the source.
   */
  end: number

  /**
   * Inclusive start offset in the source.
   */
  start: number
}

/**
 * Removes query and hash suffixes from a module id.
 *
 * @param id - Module id to normalize.
 * @returns Module id without query or hash suffixes.
 */
function getCleanId(id: string): string {
  const [cleanId] = id.split(/[?#]/u, 1)

  return cleanId
}

/**
 * Heuristically determines whether a less-than sign starts JSX.
 *
 * @param code - Full source text.
 * @param start - Index of the less-than sign.
 * @param jsxDepth - Current JSX nesting depth.
 * @returns Whether the position likely starts a JSX tag.
 */
function isPossibleJsxStart(
  code: string,
  start: number,
  jsxDepth: number,
): boolean {
  if (code[start] !== '<') {
    return false
  }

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
 * Computes how a JSX tag changes the current nesting depth.
 *
 * @param tag - Complete JSX tag text.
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
 * Updates JSX nesting while excluding TypeScript generic parameters.
 *
 * @param code - Source containing the candidate tag.
 * @param start - Index of the opening `<`.
 * @param end - Offset after the closing `>`.
 * @param depth - JSX nesting depth before the tag.
 * @returns Updated depth, bounded below by zero.
 */
function getNextJsxDepth(
  code: string,
  start: number,
  end: number,
  depth: number,
): number {
  if (depth === 0 && isGenericParameterTag(code, end)) {
    return depth
  }

  return Math.max(0, depth + getJsxDepthDelta(code.slice(start, end)))
}

/**
 * Scan result for a JavaScript template literal.
 */
interface TemplateProtectedResult {
  /**
   * Offset after the closing backtick or the scan limit if unterminated.
   */
  end: number

  /**
   * Literal segments and protected tokens inside substitutions.
   */
  ranges: SourceRange[]
}

/**
 * Source and scan boundaries for a JavaScript template literal.
 */
interface TemplateProtectedContext {
  /**
   * Source containing the template and its substitutions.
   */
  code: string

  /**
   * Finds protected tokens within a substitution.
   *
   * @param code - Original source text.
   * @param start - First offset inside the substitution.
   * @param limit - Exclusive end of the substitution body.
   * @returns Protected ranges in the original source.
   */
  collectProtectedRanges: (
    code: string,
    start: number,
    limit: number,
  ) => SourceRange[]
  /**
   * Exclusive upper bound for the template scan.
   */
  limit: number

  /**
   * Index of the opening backtick.
   */
  start: number
}

/**
 * Collects protected quasi ranges while leaving template substitutions scannable.
 *
 * @param context - Template scan context.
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

      return {
        end: i + 1,
        ranges,
      }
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
        return {
          end: expressionEnd,
          ranges,
        }
      }

      protectedStart = expressionEnd - 1
      i = expressionEnd
    } else {
      i += 1
    }
  }

  ranges.push({ end: limit, start: protectedStart })

  return {
    end: limit,
    ranges,
  }
}

/**
 * Collects JavaScript lexical ranges that must not be treated as markup.
 *
 * @param code - Full source text.
 * @param start - Inclusive scan start.
 * @param limit - Exclusive scan boundary.
 * @returns Ranges covering strings, template text, comments, and regexes.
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

    if (isPossibleJsxStart(code, i, jsxDepth)) {
      const tagEnd = findTagEnd(code, i, limit) + 1

      if (tagEnd > i + 1) {
        jsxDepth = getNextJsxDepth(code, i, tagEnd, jsxDepth)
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
    } else if (ch === '`') {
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

      if (tokenEnd !== undefined) {
        nextIndex = tokenEnd
        ranges.push({ end: tokenEnd, start: i })
      }
    }

    i = nextIndex
  }

  return ranges
}

/**
 * Reports whether a module id represents JSX or TSX source.
 *
 * @param id - Module id to inspect.
 * @returns Whether the clean module id has a JSX-capable extension.
 */
export function isJsxModule(id: string): boolean {
  return /\.[cm]?[jt]sx$/iu.test(getCleanId(id))
}
