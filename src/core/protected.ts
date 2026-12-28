import { getJavaScriptProtectedRanges } from './protected-javascript'
import type { SourceRange } from './protected-javascript'
import { readBracedEnd } from './value'

export { isJsxModule } from './protected-javascript'
export type { SourceRange } from './protected-javascript'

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
 * Locates the Astro frontmatter block at the start of a source file.
 *
 * @param code - Full Astro source text.
 * @returns Frontmatter range, or an empty array when none exists.
 */
function getAstroFrontmatterRange(code: string): SourceRange[] {
  const opening = /^(?:\uFEFF)?---[\t ]*\r?\n/u.exec(code)

  if (!opening) {
    return []
  }

  const closing = /^---[\t ]*(?:\r?\n|$)/gmu

  closing.lastIndex = opening[0].length
  const match = closing.exec(code)

  if (!match) {
    return [{ end: code.length, start: 0 }]
  }

  return [{ end: match.index + match[0].length, start: 0 }]
}

/**
 * Locates fenced code blocks in MDX source.
 *
 * @param code - Full MDX source text.
 * @returns Ranges occupied by fenced code blocks.
 */
function getMdxFenceRanges(code: string): SourceRange[] {
  const ranges: SourceRange[] = []
  const opening = /^ {0,3}(?<marker>`{3,}|~{3,})[^\r\n]*(?:\r?\n|$)/gmu
  let match = opening.exec(code)

  while (match) {
    const marker = match.groups?.marker

    if (marker === undefined) {
      break
    }

    const [markerChar] = marker
    const closing = new RegExp(
      `^ {0,3}${markerChar}{${marker.length},}[\\t ]*(?:\\r?\\n|$)`,
      'gmu',
    )

    closing.lastIndex = opening.lastIndex
    const closingMatch = closing.exec(code)
    const end = closingMatch
      ? closingMatch.index + closingMatch[0].length
      : code.length

    ranges.push({ end, start: match.index })
    opening.lastIndex = end
    match = opening.exec(code)
  }

  return ranges
}

/**
 * Reads the end of a contiguous backtick marker.
 *
 * @param code - Full source text.
 * @param start - Index of the first backtick.
 * @returns Index immediately after the backtick run.
 */
function readBacktickRunEnd(code: string, start: number): number {
  let end = start

  while (code[end] === '`') {
    end += 1
  }

  return end
}

/**
 * Creates a forward-only lookup for nondecreasing source offsets.
 *
 * @param ranges - Protected ranges sorted by start offset.
 * @returns A function returning the exclusive end of the containing range,
 * or `undefined` outside protected text.
 */
export function createRangeScanner(ranges: SourceRange[]) {
  let index = 0

  return (position: number): number | undefined => {
    while (index < ranges.length && ranges[index].end <= position) {
      index += 1
    }

    const range = ranges.at(index)

    return range && range.start <= position ? range.end : undefined
  }
}

/**
 * Locates inline code spans outside fenced MDX code blocks.
 *
 * @param code - Full MDX source text.
 * @param fenceRanges - Existing fenced code ranges to skip.
 * @returns Ranges occupied by inline code spans.
 */
function getMdxInlineCodeRanges(
  code: string,
  fenceRanges: SourceRange[],
): SourceRange[] {
  const ranges: SourceRange[] = []
  const getFenceEnd = createRangeScanner(fenceRanges)
  let i = 0

  while (i < code.length) {
    const fenceEnd = getFenceEnd(i)

    if (fenceEnd !== undefined) {
      i = fenceEnd
    } else if (code[i] === '`') {
      const openingEnd = readBacktickRunEnd(code, i)
      const marker = code.slice(i, openingEnd)
      let closingStart = code.indexOf(marker, openingEnd)

      while (
        closingStart !== -1
        && readBacktickRunEnd(code, closingStart)
          !== closingStart + marker.length
      ) {
        closingStart = code.indexOf(marker, closingStart + marker.length)
      }

      if (closingStart === -1) {
        i = openingEnd
      } else {
        const end = closingStart + marker.length

        ranges.push({ end, start: i })
        i = end
      }
    } else {
      i += 1
    }
  }

  return ranges
}

/**
 * Collects protected JavaScript tokens inside template expressions.
 *
 * @param code - Full template source text.
 * @param opening - Expression opening marker.
 * @param skippedRanges - Ranges that must not be scanned for expressions.
 * @returns Protected lexical ranges found inside expressions.
 */
function getExpressionProtectedRanges(
  code: string,
  opening: '{' | '{{',
  skippedRanges: SourceRange[] = [],
): SourceRange[] {
  const ranges: SourceRange[] = []
  let i = 0
  const getSkippedEnd = createRangeScanner(skippedRanges)

  while (i < code.length) {
    const start = code.indexOf(opening, i)

    if (start === -1) {
      break
    }

    const skippedEnd = getSkippedEnd(start)

    if (skippedEnd !== undefined) {
      i = skippedEnd
    } else {
      const end = readBracedEnd(code, start)
      const closing = '}'.repeat(opening.length)
      const hasClosing = code.slice(end - closing.length, end) === closing
      const expressionEnd = hasClosing ? end - closing.length : end

      ranges.push(
        ...getJavaScriptProtectedRanges(
          code,
          start + opening.length,
          expressionEnd,
        ),
      )
      i = Math.max(end, start + opening.length)
    }
  }

  return ranges
}

/**
 * Collects source ranges that must not be interpreted as template tags.
 *
 * @param code - Full module source text.
 * @param id - Module id used to select language-specific protection.
 * @returns Sorted protected source ranges.
 */
export function getProtectedRanges(code: string, id: string): SourceRange[] {
  const cleanId = getCleanId(id)

  if (/\.[cm]?[jt]sx$/iu.test(cleanId)) {
    return getJavaScriptProtectedRanges(code)
  }

  if (/\.astro$/iu.test(cleanId)) {
    const frontmatterRanges = getAstroFrontmatterRange(code)

    return [
      ...frontmatterRanges,
      ...getExpressionProtectedRanges(code, '{', frontmatterRanges),
    ].toSorted((left, right) => left.start - right.start)
  }

  if (/\.mdx$/iu.test(cleanId)) {
    const fenceRanges = getMdxFenceRanges(code)
    const literalRanges = [
      ...fenceRanges,
      ...getMdxInlineCodeRanges(code, fenceRanges),
    ].toSorted((left, right) => left.start - right.start)

    return [
      ...literalRanges,
      ...getExpressionProtectedRanges(code, '{', literalRanges),
    ].toSorted((left, right) => left.start - right.start)
  }

  if (/\.svelte$/iu.test(cleanId)) {
    return getExpressionProtectedRanges(code, '{')
  }

  if (/\.vue$/iu.test(cleanId)) {
    return getExpressionProtectedRanges(code, '{{')
  }

  return []
}
