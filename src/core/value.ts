import { canStartRegex } from './javascript-context'

/**
 * Advances the cursor over whitespace.
 *
 * @param input - Source string.
 * @param start - Start index.
 * @returns First non-whitespace offset at or after `start`, or the input length.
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
 * @param input - Source string.
 * @param start - Start index pointing to quote char.
 * @returns Offset after the quoted value, or the input length if unclosed.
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
 * @param input - Full JavaScript source text.
 * @param start - Index of the opening backtick.
 * @returns Offset after the template literal, or the input length if unclosed.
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
      i = readBracedEnd(input, i + 1)
    } else {
      i += 1
    }
  }

  return i
}

/**
 * Skips ASCII letters following a regex literal without validating flags.
 *
 * @param input - JavaScript source text.
 * @param start - Offset after the closing slash.
 * @returns Offset after the last flag, or `start` if none were found.
 */
function readRegexFlagsEnd(input: string, start: number): number {
  let i = start

  while (i < input.length && /[A-Za-z]/u.test(input[i])) {
    i += 1
  }

  return i
}

/**
 * Reads a JavaScript regular-expression literal and its flags.
 *
 * @param input - Full JavaScript source text.
 * @param start - Index of the opening slash.
 * @returns Offset after the flags, or `start + 1` if unterminated.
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
        return readRegexFlagsEnd(input, i + 1)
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
 * Reads a JavaScript string, template literal, comment, or regular expression.
 *
 * @param input - Source string.
 * @param start - Token start index.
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

  if (ch !== '/') {
    return undefined
  }

  if (input[start + 1] === '/') {
    const lineEnd = input.indexOf('\n', start + 2)

    return lineEnd === -1 ? input.length : lineEnd
  }

  if (input[start + 1] === '*') {
    const commentEnd = input.indexOf('*/', start + 2)

    return commentEnd === -1 ? input.length : commentEnd + 2
  }

  return canStartRegex(input, start) ? readRegex(input, start) : undefined
}

/**
 * Reads a braced JavaScript expression while skipping lexical constructs.
 *
 * @param input - Source string.
 * @param start - Start index pointing to opening brace.
 * @returns Offset after the braced expression, or the input length if unclosed.
 */
export function readBracedEnd(input: string, start: number): number {
  let i = start
  let depth = 0

  while (i < input.length) {
    const ch = input[i]
    const tokenEnd = readJavaScriptTokenEnd(input, i)
    let nextIndex = i + 1

    if (tokenEnd !== undefined) {
      nextIndex = tokenEnd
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
 * @param input - Source string.
 * @param start - Start index.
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
 * @param input - Source string.
 * @param start - Start index.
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
 * @param rawValuePart - Raw source after attribute name.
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

/**
 * Finds the closing angle bracket outside quotes and braced expressions.
 *
 * @param code - Source containing the tag.
 * @param start - Index of the opening `<`.
 * @param limit - Exclusive scan boundary.
 * @returns Index of the closing `>`, or `-1` if none occurs before the limit.
 */
export function findTagEnd(
  code: string,
  start: number,
  limit = code.length,
): number {
  let i = start + 1

  while (i < limit) {
    const ch = code[i]

    if (ch === '>') {
      return i
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      i = readQuoted(code, i)
    } else if (ch === '{') {
      i = readBracedEnd(code, i)
    } else {
      i += 1
    }
  }

  return -1
}
