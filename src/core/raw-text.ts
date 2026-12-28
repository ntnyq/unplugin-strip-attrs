import { getTagName } from './pattern'

/**
 * Elements whose contents are skipped in all supported formats.
 */
const RAW_TEXT_TAG_NAMES = new Set(['script', 'style'])

/**
 * Additional elements whose contents are skipped only in HTML files.
 */
const HTML_TEXT_TAG_NAMES = new Set([
  'iframe',
  'noembed',
  'noframes',
  'textarea',
  'title',
  'xmp',
])

/**
 * Inputs for locating the next tag after a possible text block.
 */
interface RawTextContext {
  /**
   * Source containing the current tag.
   */
  code: string

  /**
   * Index of the closing `>` in the source.
   */
  end: number

  /**
   * Module id used to select HTML-specific parsing rules.
   */
  id: string

  /**
   * Complete tag literal, including angle brackets.
   */
  tag: string
}

/**
 * Reports whether a module uses HTML raw-text parsing rules.
 *
 * @param id - Module id to inspect.
 * @returns Whether the clean id represents an HTML file.
 */
export function isHtmlModule(id: string): boolean {
  const [cleanId] = id.split(/[?#]/u, 1)

  return /\.html$/iu.test(cleanId)
}

/**
 * Determines whether a parsed tag opens a raw-text block.
 *
 * @param tag - Full tag literal.
 * @returns Whether the tag is opening and not self-closing.
 */
function isOpenTag(tag: string): boolean {
  const isClosingTag = /^<\s*\//u.test(tag)
  const isSelfClosing = /\/\s*>$/u.test(tag)

  return !isClosingTag && !isSelfClosing
}

/**
 * Finds the matching raw-text closing tag index.
 *
 * @param code - Full source text.
 * @param from - Start index for searching.
 * @param tagName - Tag name to close.
 * @returns Closing tag start index or `-1`.
 */
function findRawTextCloseStart(
  code: string,
  from: number,
  tagName: string,
): number {
  let closeStart = code.indexOf('</', from)

  while (closeStart !== -1) {
    const nameStart = closeStart + 2
    const nameEnd = nameStart + tagName.length
    const name = code.slice(nameStart, nameEnd)
    const boundary = code[nameEnd]

    if (
      /^[A-Za-z]+$/u.test(name)
      && name.toLowerCase() === tagName
      && (boundary === '>' || boundary === '/' || /\s/u.test(boundary || ''))
    ) {
      return closeStart
    }

    closeStart = code.indexOf('</', nameStart)
  }

  return -1
}

/**
 * Advances past raw-text content after transforming an opening tag.
 *
 * @param context - Raw-text scan context.
 * @returns Offset after a normal tag, at a matching closing tag, or at EOF.
 */
export function getNextIndexAfterRawText(context: RawTextContext): number {
  const { code, end, id, tag } = context
  const tagName = getTagName(tag)

  if (tagName === undefined || !isOpenTag(tag)) {
    return end + 1
  }

  const isHtml = isHtmlModule(id)

  // HTML plaintext consumes the rest of the document, even a closing tag.
  if (isHtml && tagName === 'plaintext') {
    return code.length
  }

  const hasRawText =
    RAW_TEXT_TAG_NAMES.has(tagName)
    || (isHtml && HTML_TEXT_TAG_NAMES.has(tagName))

  if (!hasRawText) {
    return end + 1
  }

  const closeStart = findRawTextCloseStart(code, end + 1, tagName)

  return closeStart === -1 ? code.length : closeStart
}
