import { isIdentifierChar } from './pattern'

/**
 * Inputs for a backward search through nested delimiters.
 */
interface DelimiterSearchContext {
  /**
   * Character that increases the nesting depth during the search.
   */
  closing: string

  /**
   * JavaScript source containing the delimiter pair.
   */
  input: string

  /**
   * Character that decreases the nesting depth during the search.
   */
  opening: string

  /**
   * Index of the closing delimiter whose match is sought.
   */
  start: number
}

/**
 * Finds the matching opening delimiter while scanning backwards.
 *
 * @param context - Delimiter search parameters.
 * @returns Matching opening index or `-1`.
 */
function findOpeningDelimiter(context: DelimiterSearchContext): number {
  const { closing, input, opening, start } = context
  let depth = 1

  for (let i = start - 1; i >= 0; i -= 1) {
    if (input[i] === closing) {
      depth += 1
    } else if (input[i] === opening) {
      depth -= 1

      if (depth === 0) {
        return i
      }
    }
  }

  return -1
}

/**
 * Reports whether a closing parenthesis belongs to a control statement.
 *
 * @param input - Full JavaScript source text.
 * @param start - Index of the closing parenthesis.
 * @returns Whether a statement can begin with a regex after the parenthesis.
 */
function isControlConditionEnd(input: string, start: number): boolean {
  const opening = findOpeningDelimiter({
    closing: ')',
    input,
    opening: '(',
    start,
  })

  if (opening === -1) {
    return false
  }

  const prefix = input.slice(0, opening).trimEnd()

  return /(?:^|\W)(?:catch|for|if|switch|while|with)$/u.test(prefix)
}

/**
 * Reports whether a closing brace ends a statement-level block.
 *
 * @param input - Full JavaScript source text.
 * @param start - Index of the closing brace.
 * @returns Whether a statement can begin with a regex after the block.
 */
function isStatementBlockEnd(input: string, start: number): boolean {
  const opening = findOpeningDelimiter({
    closing: '}',
    input,
    opening: '{',
    start,
  })

  if (opening === -1) {
    return false
  }

  const prefix = input.slice(0, opening).trimEnd()

  if (!prefix || /[;{}]$/u.test(prefix)) {
    return true
  }

  if (prefix.endsWith(')')) {
    const closingParenthesis = prefix.length - 1
    const openingParenthesis = findOpeningDelimiter({
      closing: ')',
      input: prefix,
      opening: '(',
      start: closingParenthesis,
    })

    if (
      openingParenthesis !== -1
      && (isControlConditionEnd(prefix, closingParenthesis)
        || /(?:^|\W)(?:async\s+)?function(?:\s+[\w$]+)?$/u.test(
          prefix.slice(0, openingParenthesis).trimEnd(),
        ))
    ) {
      return true
    }
  }

  return /(?:^|\W)(?:class|do|else|finally|try)(?:\s+[\w$]+)?$/u.test(prefix)
}

/**
 * Determines whether a slash can start a JavaScript regular expression.
 *
 * @param input - Full JavaScript source text.
 * @param start - Index of the slash character.
 * @returns Whether the slash can begin a regular-expression literal.
 */
export function canStartRegex(input: string, start: number): boolean {
  let i = start - 1

  while (i >= 0 && /\s/u.test(input[i])) {
    i -= 1
  }

  if (i < 0) {
    return true
  }

  const previous = input[i]

  if ((previous === '+' || previous === '-') && input[i - 1] === previous) {
    return false
  }

  if (previous === '}') {
    return isStatementBlockEnd(input, i)
  }

  if (previous === ')') {
    return isControlConditionEnd(input, i)
  }

  if (/[!%&(*+,/:;<=>?[^{|~-]/u.test(previous)) {
    return true
  }

  return followsRegexKeyword(input, i)
}

/**
 * Checks the word immediately before a possible regex literal.
 *
 * @param input - JavaScript source text.
 * @param end - Inclusive end of the preceding word.
 * @returns Whether the word can introduce a regex literal.
 */
function followsRegexKeyword(input: string, end: number): boolean {
  let i = end
  const wordEnd = i + 1

  while (i >= 0 && isIdentifierChar(input[i])) {
    i -= 1
  }

  const previousWord = input.slice(i + 1, wordEnd)

  return /^(?:await|case|delete|in|instanceof|new|of|return|throw|typeof|void|yield)$/u.test(
    previousWord,
  )
}
