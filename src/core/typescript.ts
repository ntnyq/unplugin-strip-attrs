import { readBracedEnd, readJavaScriptTokenEnd, skipWhitespace } from './value'

/**
 * Reads a balanced parenthesized expression.
 *
 * @param code - Full source text.
 * @param start - Index of the opening parenthesis.
 * @returns Index after the closing parenthesis or `undefined`.
 */
function readParenthesizedEnd(code: string, start: number): number | undefined {
  let depth = 0
  let i = start

  while (i < code.length) {
    const ch = code[i]
    const tokenEnd = readJavaScriptTokenEnd(code, i)
    let nextIndex = i + 1

    if (tokenEnd !== undefined && tokenEnd > i + 1) {
      nextIndex = tokenEnd
    } else if (ch === '{') {
      nextIndex = readBracedEnd(code, i)
    } else if (ch === '(') {
      depth += 1
    } else if (ch === ')') {
      depth -= 1

      if (depth === 0) {
        return i + 1
      }
    }

    i = nextIndex
  }

  return undefined
}

/**
 * Tracks one delimiter pair while scanning a TypeScript return type.
 *
 * @param depth - Number of unmatched opening delimiters.
 * @param ch - Current character in the type annotation.
 * @param open - Character that increases nesting.
 * @param close - Character that decreases nesting.
 * @returns Updated depth, bounded below by zero.
 */
function nextDepth(
  depth: number,
  ch: string,
  open: string,
  close: string,
): number {
  if (ch === open) {
    return depth + 1
  }

  return ch === close ? Math.max(0, depth - 1) : depth
}

/**
 * Finds the arrow after an optional TypeScript return annotation.
 *
 * @param code - Full source text.
 * @param start - Index after the annotation colon.
 * @returns Whether a top-level arrow follows the return type.
 */
function hasReturnTypeArrow(code: string, start: number): boolean {
  const depth = { angle: 0, parenthesis: 0, square: 0 }
  let i = start

  while (i < code.length) {
    const ch = code[i]
    const topLevel = depth.angle + depth.parenthesis + depth.square === 0

    if (topLevel && (ch === ';' || ch === '=')) {
      return code.startsWith('=>', i)
    }

    const tokenEnd = readJavaScriptTokenEnd(code, i)

    if (tokenEnd !== undefined) {
      i = tokenEnd
    } else if (ch === '{') {
      i = readBracedEnd(code, i)
    } else {
      depth.angle = nextDepth(depth.angle, ch, '<', '>')
      depth.parenthesis = nextDepth(depth.parenthesis, ch, '(', ')')
      depth.square = nextDepth(depth.square, ch, '[', ']')
      i += 1
    }
  }

  return false
}

/**
 * Distinguishes a TypeScript generic parameter list from a JSX tag.
 *
 * @param code - Full source text.
 * @param tagEnd - Index immediately after the candidate.
 * @returns Whether the candidate starts a generic arrow function.
 */
export function isGenericParameterTag(code: string, tagEnd: number): boolean {
  let nextIndex = skipWhitespace(code, tagEnd)

  if (code[nextIndex] !== '(') {
    return false
  }

  const parametersEnd = readParenthesizedEnd(code, nextIndex)

  if (parametersEnd === undefined) {
    return false
  }

  nextIndex = skipWhitespace(code, parametersEnd)

  if (code.startsWith('=>', nextIndex)) {
    return true
  }

  return code[nextIndex] === ':' && hasReturnTypeArrow(code, nextIndex + 1)
}
