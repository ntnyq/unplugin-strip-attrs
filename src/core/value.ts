import type { QuoteChar } from '../types'
import { canStartRegex } from './javascript-context'

/**
 * Advances the cursor over whitespace.
 *
 * @param input Source string.
 * @param start Start index.
 * @returns Index after trailing whitespace.
 */
export function skipWhitespace(input: string, start: number): number {
  let i = start
  while (i < input.length && /\s/u.test(input[i])) {
    i += 1
  }
  return i
}

/**
 * Reads a quoted value and returns the position after the closing quote.
 *
 * @param input Source string.
 * @param start Start index pointing to quote char.
 * @returns Index after the quoted value.
 */
function readQuoted(input: string, start: number): number {
  const quote = input[start]
  let i = start + 1
  let escaped = false

  while (i < input.length) {
    const ch = input[i]
    if (!escaped && ch === quote) {
      return i + 1
    }

    escaped = !escaped && ch === '\\'
    i += 1
  }

  return i
}

/**
 * Reads a JavaScript template literal, including nested substitutions.
 *
 * @param input Full JavaScript source text.
 * @param start Index of the opening backtick.
 * @returns Index after the template literal.
 */
function readTemplate(input: string, start: number): number {
  let i = start + 1
  let escaped = false

  while (i < input.length) {
    const ch = input[i]
    if (escaped) {
      escaped = false
      i += 1
    } else if (ch === '\\') {
      escaped = true
      i += 1
    } else if (ch === '`') {
      return i + 1
    } else if (ch === '$' && input[i + 1] === '{') {
      // oxlint-disable-next-line no-use-before-define -- Template and expression readers are mutually recursive.
      i = readBracedEnd(input, i + 1)
    } else {
      i += 1
    }
  }

  return i
}

/**
 * Reads a JavaScript regular-expression literal and its flags.
 *
 * @param input Full JavaScript source text.
 * @param start Index of the opening slash.
 * @returns Index after the literal, or the fallback cursor when unterminated.
 */
function readRegex(input: string, start: number): number {
  let i = start + 1
  let escaped = false
  let inCharacterClass = false

  while (i < input.length) {
    const ch = input[i]
    if (!escaped) {
      if (ch === '[') {
        inCharacterClass = true
      } else if (ch === ']') {
        inCharacterClass = false
      } else if (ch === '/' && !inCharacterClass) {
        i += 1
        while (i < input.length && /[A-Za-z]/u.test(input[i])) {
          i += 1
        }
        return i
      } else if (ch === '\n' || ch === '\r') {
        return start + 1
      }
    }

    escaped = !escaped && ch === '\\'
    i += 1
  }

  return start + 1
}

/**
 * Reads a JavaScript string, comment, or regular expression token.
 *
 * @param input Source string.
 * @param start Token start index.
 * @returns Token end index, or `undefined` when no protected token starts here.
 */
export function readJavaScriptTokenEnd(
  input: string,
  start: number,
): number | undefined {
  const ch = input[start]
  if (ch === '"' || ch === "'") {
    return readQuoted(input, start)
  }

  if (ch === '`') {
    return readTemplate(input, start)
  }

  if (ch === '/' && input[start + 1] === '/') {
    const lineEnd = input.indexOf('\n', start + 2)
    return lineEnd === -1 ? input.length : lineEnd
  }

  if (ch === '/' && input[start + 1] === '*') {
    const commentEnd = input.indexOf('*/', start + 2)
    return commentEnd === -1 ? input.length : commentEnd + 2
  }

  if (ch === '/' && canStartRegex(input, start)) {
    return readRegex(input, start)
  }
}

/**
 * Reads a braced JavaScript expression while skipping lexical constructs.
 *
 * @param input Source string.
 * @param start Start index pointing to opening brace.
 * @returns Index after the braced expression.
 */
export function readBracedEnd(input: string, start: number): number {
  let i = start
  let depth = 0
  let quote: QuoteChar = ''
  let escaped = false

  while (i < input.length) {
    const ch = input[i]
    let nextIndex = i + 1

    if (quote) {
      if (!escaped && ch === quote) {
        quote = ''
      }
      escaped = !escaped && ch === '\\'
    } else if (ch === '"' || ch === "'") {
      quote = ch
      escaped = false
    } else if (ch === '`') {
      nextIndex = readTemplate(input, i)
    } else if (ch === '/') {
      const tokenEnd = readJavaScriptTokenEnd(input, i)
      if (tokenEnd !== undefined) {
        nextIndex = tokenEnd
      }
    } else if (ch === '{') {
      depth += 1
    } else if (ch === '}') {
      depth -= 1
      if (depth === 0) {
        return i + 1
      }
    }

    i = nextIndex
  }

  return i
}

/**
 * Reads an unquoted value until a tag boundary.
 *
 * @param input Source string.
 * @param start Start index.
 * @returns Index after the unquoted value.
 */
function readBare(input: string, start: number): number {
  let i = start
  while (i < input.length && !/\s|>/u.test(input[i])) {
    if (input[i] === '/' && input[i + 1] === '>') {
      break
    }
    i += 1
  }
  return i
}

/**
 * Reads the end index for an attribute value in any supported syntax.
 *
 * @param input Source string.
 * @param start Start index.
 * @returns Index after the attribute value.
 */
export function readValueEnd(input: string, start: number): number {
  if (input[start] === '"' || input[start] === "'") {
    return readQuoted(input, start)
  }

  if (input[start] === '{') {
    return readBracedEnd(input, start)
  }

  return readBare(input, start)
}

/**
 * Parses an attribute source segment to extract a normalized attribute value.
 *
 * @param rawValuePart Raw source after attribute name.
 * @returns Parsed attribute value or `undefined` for valueless attributes.
 */
export function parseAttrValue(rawValuePart: string): string | undefined {
  const eqIndex = rawValuePart.indexOf('=')
  if (eqIndex === -1) {
    return undefined
  }

  const raw = rawValuePart.slice(eqIndex + 1).trim()
  if (!raw) {
    return ''
  }

  const [first] = raw
  const last = raw.at(-1)
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return raw.slice(1, -1)
  }

  if (first === '{' && last === '}') {
    return raw.slice(1, -1).trim()
  }

  return raw
}
