// A skill answers in Markdown and points at its passages as [n]. Only the
// little Markdown a model writes is drawn: headings, lists, bold, italics, code.

export const INLINE_MD = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[\d+(?:\s*[,–-]\s*\d+)*\])/g

// The source numbers in a citation: «[2]», «[1, 3]» or a range «[2–4]».
// A range is spelled out, so each source gets its own link.
export function citeNumbers(cite) {
  const nums = []
  for (const part of cite.slice(1, -1).split(/\s*,\s*/)) {
    const [from, to] = part.split(/\s*[–-]\s*/).map(Number)
    if (to == null || to < from || to - from > 20) nums.push(from, ...(to == null ? [] : [to]))
    else for (let n = from; n <= to; n++) nums.push(n)
  }
  return nums
}

// Bygger et tre av listepunkter ut fra innrykk, så underpunkter vises nestet.
export function buildListTree(items) {
  const root = { children: [] }
  const stack = [{ indent: -1, node: root }]
  for (const it of items) {
    while (stack.length > 1 && it.indent <= stack[stack.length - 1].indent) stack.pop()
    const node = { kind: it.kind, text: it.text, children: [] }
    stack[stack.length - 1].node.children.push(node)
    stack.push({ indent: it.indent, node })
  }
  return root.children
}

// The little Markdown a model writes, as blocks: headings, paragraphs, tables
// and (nested) lists. Kept apart from the drawing so it can be tested.
export function parseMarkdown(text) {
  const blocks = []
  let list = null, para = [], table = null
  const flushPara = () => { if (para.length) { blocks.push({ t: 'p', text: para.join(' ') }); para = [] } }
  const flushList = () => { if (list) { blocks.push({ t: 'list', nodes: buildListTree(list) }); list = null } }
  // | a | b | lines; a |---|---| line under the first row makes that row the head.
  const flushTable = () => {
    if (!table) return
    const rows = table.map(l => l.slice(1, -1).split('|').map(c => c.trim()))
    const sepAt = rows.findIndex(r => r.every(c => /^:?-{2,}:?$/.test(c)))
    blocks.push({ t: 'table', head: sepAt === 1 ? rows[0] : null, rows: rows.filter((_, i) => i !== sepAt && !(sepAt === 1 && i === 0)) })
    table = null
  }
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim()
    if (/^\|.*\|$/.test(line) && line.length > 2) {
      flushPara(); flushList()
      if (!table) table = []
      table.push(line)
      continue
    }
    flushTable()
    const indent = raw.replace(/\t/g, '    ').match(/^ */)[0].length
    const h = line.match(/^(#{1,4})\s+(.*)$/)
    const ul = line.match(/^[-*•]\s+(.*)$/)
    const ol = line.match(/^\d+[.)]\s+(.*)$/)
    // Tom linje avslutter avsnitt, men ikke en liste — modellen legger ofte luft mellom punktene.
    if (!line) { flushPara(); continue }
    if (h) { flushPara(); flushList(); blocks.push({ t: 'h', level: h[1].length, text: h[2] }); continue }
    if (ul || ol) {
      flushPara()
      if (!list) list = []
      list.push({ kind: ul ? 'ul' : 'ol', text: (ul || ol)[1], indent })
      continue
    }
    // Innrykket tekst rett etter et punkt hører til det punktet.
    if (list && indent > 0) { list[list.length - 1].text += ' ' + line; continue }
    flushList()
    para.push(line)
  }
  flushPara(); flushList(); flushTable()
  return blocks
}
