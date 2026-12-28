import type { OptionsResolved, RemoveAttrContext } from '../types'
import { isTagNameChar, matchesPattern, normalizeAttrName } from './pattern'
import {
  parseAttrValue,
  readBracedEnd,
  readValueEnd,
  skipWhitespace,
} from './value'

/**
 * Attribute data used by removal and preservation rules.
 */
interface AttrToken {
  /**
   * Range including the braces of an expression value, if present.
   */
  expressionRange: SourceRange | undefined

  /**
   * Attribute name with the binding prefix removed.
   */
  name: string

  /**
   * Parsed value or `undefined` for a valueless attribute.
   */
  value: string | undefined
}

/**
 * Half-open range relative to the opening `<` of the tag.
 */
interface SourceRange {
  /**
   * Offset immediately after the segment.
   */
  end: number

  /**
   * Offset of the first character in the segment.
   */
  start: number
}

/**
 * Edits and retained expressions identified in a single tag.
 */
interface TagStripResult {
  /**
   * Whether any attributes were marked for removal.
   */
  changed: boolean

  /**
   * Retained expressions to scan recursively for nested tags.
   */
  expressionRanges: SourceRange[]

  /**
   * Attribute spans to delete, including adjacent whitespace.
   */
  removedRanges: SourceRange[]
}

/**
 * One tag segment and the offset where parsing resumes.
 */
type TagPart =
  | { type: 'end'; next: number }
  | { type: 'expression'; range: SourceRange; next: number }
  | { type: 'raw'; next: number }
  | { type: 'attr'; token: AttrToken; next: number }

/**
 * Determines whether a tag should be skipped entirely.
 *
 * @param tag - Full tag literal.
 * @param options - Resolved plugin options.
 * @returns Skip metadata with parse cursor index.
 */
function shouldSkipTag(
  tag: string,
  options: OptionsResolved,
): { skip: boolean; index: number } {
  let i = skipWhitespace(tag, 1)

  if (tag[i] === '/' || tag[i] === '!' || tag[i] === '?') {
    return {
      skip: true,
      index: i,
    }
  }

  const start = i

  while (i < tag.length && isTagNameChar(tag[i])) {
    i += 1
  }

  if (start === i) {
    return {
      skip: true,
      index: i,
    }
  }

  const tagName = tag.slice(start, i)
  const skip = options.ignoreTagNames.some(pattern =>
    matchesPattern(tagName, pattern, options.caseSensitive),
  )

  return {
    skip,
    index: i,
  }
}

/**
 * Reads an end marker, expression, raw segment, or attribute.
 *
 * @param tag - Full tag literal.
 * @param start - Current cursor index.
 * @returns Parsed tag segment.
 */
function readTagPart(tag: string, start: number): TagPart {
  const wsEnd = skipWhitespace(tag, start)

  if (tag[wsEnd] === '>') {
    return {
      type: 'end',
      next: wsEnd + 1,
    }
  }

  if (tag[wsEnd] === '/' && tag[wsEnd + 1] === '>') {
    return {
      type: 'end',
      next: wsEnd + 2,
    }
  }

  if (tag[wsEnd] === '{') {
    const next = readBracedEnd(tag, wsEnd)

    return {
      type: 'expression',
      range: { end: next, start: wsEnd },
      next,
    }
  }

  let i = wsEnd
  const nameStart = i

  while (i < tag.length && /[^\s=/>]/u.test(tag[i])) {
    i += 1
  }

  if (nameStart === i) {
    return {
      type: 'raw',
      next: i + 1,
    }
  }

  const rawName = tag.slice(nameStart, i)
  const afterName = i
  let expressionRange: SourceRange | undefined = undefined

  i = skipWhitespace(tag, i)

  if (tag[i] === '=') {
    i += 1
    i = skipWhitespace(tag, i)
    const valueStart = i

    i = readValueEnd(tag, i)

    if (tag[valueStart] === '{') {
      expressionRange = { end: i, start: valueStart }
    }
  }

  const rawValuePart = tag.slice(afterName, i)

  return {
    type: 'attr',
    token: {
      expressionRange,
      name: normalizeAttrName(rawName),
      value: parseAttrValue(rawValuePart),
    },
    next: i,
  }
}

/**
 * Decides if a matched removable attribute should still be preserved.
 *
 * @param token - Parsed attribute token.
 * @param id - Module id.
 * @param options - Resolved plugin options.
 * @returns Whether the attribute should be kept.
 */
function shouldKeepAttr(
  token: AttrToken,
  id: string,
  options: OptionsResolved,
): boolean {
  const ctx: RemoveAttrContext = {
    id,
    attrName: token.name,
    attrValue: token.value,
  }

  const keepByName = options.keepAttrs.some(rule => {
    if (typeof rule === 'function') {
      return rule(ctx)
    }

    return matchesPattern(token.name, rule, options.caseSensitive)
  })

  const { value } = token
  const keepByValue =
    value !== undefined
    && options.keepValues.some(pattern =>
      matchesPattern(value, pattern, options.caseSensitive),
    )

  return keepByName || keepByValue
}

/**
 * Strips removable attributes from one tag literal.
 *
 * @param tag - Full tag literal.
 * @param id - Module id.
 * @param options - Resolved plugin options.
 * @returns Tag-relative removal ranges and expressions to scan.
 */
export function cleanTag(
  tag: string,
  id: string,
  options: OptionsResolved,
): TagStripResult {
  const meta = shouldSkipTag(tag, options)

  if (meta.skip) {
    return {
      changed: false,
      expressionRanges: [],
      removedRanges: [],
    }
  }

  let i = meta.index
  let changed = false
  const expressionRanges: SourceRange[] = []
  const removedRanges: SourceRange[] = []

  while (i < tag.length) {
    const partStart = i
    const part = readTagPart(tag, i)

    i = part.next

    if (part.type === 'end') {
      break
    } else if (part.type === 'expression') {
      expressionRanges.push(part.range)
    } else if (part.type === 'attr') {
      const canRemove = options.attrs.some(pattern =>
        matchesPattern(part.token.name, pattern, options.caseSensitive),
      )

      if (canRemove && !shouldKeepAttr(part.token, id, options)) {
        changed = true
        removedRanges.push({ end: part.next, start: partStart })
      } else if (part.token.expressionRange) {
        expressionRanges.push(part.token.expressionRange)
      }
    }
  }

  return {
    changed,
    expressionRanges,
    removedRanges,
  }
}
