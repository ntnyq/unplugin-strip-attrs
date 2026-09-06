import { readBracedEnd, readJavaScriptTokenEnd, skipWhitespace } from './value'

/**
 * Reads a balanced parenthesized expression.
 *
 * @param code Full source text.
 * @param start Index of the opening parenthesis.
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
}

/**
 * Finds the arrow after an optional TypeScript return annotation.
 *
 * @param code Full source text.
 * @param start Index after the annotation colon.
 * @returns Whether a top-level arrow follows the return type.
 */
function hasReturnTypeArrow(code: string, start: number): boolean {
  let angleDepth = 0
  let parenthesisDepth = 0
  let squareDepth = 0
  let i = start

  while (i < code.length) {
    if (
      angleDepth === 0 &&
      parenthesisDepth === 0 &&
      squareDepth === 0 &&
      code.startsWith('=>', i)
    ) {
      return true
    }

    const tokenEnd = readJavaScriptTokenEnd(code, i)
    const ch = code[i]
    let nextIndex = i + 1

    if (tokenEnd !== undefined && tokenEnd > i + 1) {
      nextIndex = tokenEnd
    } else if (ch === '{') {
      nextIndex = readBracedEnd(code, i)
    } else if (ch === '<') {
      angleDepth += 1
    } else if (ch === '>') {
      angleDepth = Math.max(0, angleDepth - 1)
    } else if (ch === '(') {
      parenthesisDepth += 1
    } else if (ch === ')') {
      parenthesisDepth = Math.max(0, parenthesisDepth - 1)
    } else if (ch === '[') {
      squareDepth += 1
    } else if (ch === ']') {
      squareDepth = Math.max(0, squareDepth - 1)
    } else if (
      angleDepth === 0 &&
      parenthesisDepth === 0 &&
      squareDepth === 0 &&
      (ch === ';' || ch === '=')
    ) {
      return false
    }

    i = nextIndex
  }

  return false
}

/**
 * Distinguishes a TypeScript generic parameter list from a JSX tag.
 *
 * @param code Full source text.
 * @param tagEnd Index immediately after the candidate.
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
