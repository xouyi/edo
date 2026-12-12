// Finds a quoted passage in the lesson text on the page, scrolls to it and highlights it for a moment.
// It works on the rendered article without touching the page's DOM (CSS Custom Highlight API, selection as fallback).
const ARTICLE = 'article.reader, [data-lesson-article], article'

function normalized(root: Element) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: { node: Text; start: number }[] = []
  let raw = ''
  while (walker.nextNode()) {
    const n = walker.currentNode as Text
    nodes.push({ node: n, start: raw.length })
    raw += n.data
  }
  let text = ''
  const map: number[] = []
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!
    if (/\s/.test(ch)) {
      if (text.endsWith(' ') || text === '') continue
      text += ' '
    } else text += ch.toLowerCase()
    map.push(i)
  }
  return { text, map, nodes }
}

function locate(nodes: { node: Text; start: number }[], at: number): { node: Text; offset: number } {
  let lo = 0
  for (let i = 0; i < nodes.length; i++) if (nodes[i]!.start <= at) lo = i
  return { node: nodes[lo]!.node, offset: at - nodes[lo]!.start }
}

export function findPassage(quote: string, root: Element | null = document.querySelector(ARTICLE)): Range | null {
  if (!root) return null
  const { text, map, nodes } = normalized(root)
  const q = quote.replace(/\s+/g, ' ').trim().toLowerCase().replace(/^[“"'‘]+|[”"'’…]+$/g, '')
  if (q.length < 3) return null
  let at = text.indexOf(q)
  let len = q.length
  if (at < 0 && q.length > 50) {
    // Long quotes may span markup the reader normalised differently: try the beginning.
    at = text.indexOf(q.slice(0, 50))
    len = 50
  }
  if (at < 0) return null
  const a = locate(nodes, map[at]!)
  const b = locate(nodes, map[Math.min(at + len, map.length) - 1]! + 1)
  const r = document.createRange()
  try {
    r.setStart(a.node, Math.min(a.offset, a.node.length))
    r.setEnd(b.node, Math.min(b.offset, b.node.length))
  } catch {
    return null
  }
  return r
}

let timer: ReturnType<typeof setTimeout> | undefined

/** True when the passage was found and is visible on the page. */
export function jumpToPassage(quote: string): boolean {
  const root = document.querySelector(ARTICLE)
  if (!root || root.getClientRects().length === 0) return false
  const range = findPassage(quote, root)
  if (!range) return false
  const el = range.startContainer.parentElement
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  clearTimeout(timer)
  const css = CSS as unknown as { highlights?: Map<string, unknown> }
  const HighlightCtor = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight
  if (css.highlights && HighlightCtor) {
    css.highlights.set('edo-quote', new HighlightCtor(range))
    timer = setTimeout(() => css.highlights?.delete('edo-quote'), 3200)
  } else {
    const sel = document.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
    timer = setTimeout(() => sel?.removeAllRanges(), 3200)
  }
  return true
}
