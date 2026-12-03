import { citeNumbers, INLINE_MD, parseMarkdown } from '../../../lib/markdown.js'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { C } from '../../../theme/theme.js'

export function MdInline({ text, onCite }) {
  // Bigger on a phone (32 px), with the extra height taken back by negative
  // margins so the line spacing stays as it was.
  const narrow = useNarrow()
  return String(text).split(INLINE_MD).map((part, i) => {
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i} style={{ fontWeight: 600 }}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i} style={{ fontSize: '0.92em', background: C.bg, padding: '0 4px', borderRadius: 4 }}>{part.slice(1, -1)}</code>
    if (/^\*[^*]/.test(part) && part.endsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>
    if (/^\[\d/.test(part) && onCite) {
      // The whole «[n]» is the link, padded out to a 24 px target (WCAG 2.5.8);
      // the bare digit was 6 × 14 px.
      return (
        <span key={i} style={{ whiteSpace: 'nowrap' }}>
          {citeNumbers(part).map((n, j) => (
            <a key={j} href={`#cite-${n}`} aria-label={`Kilde ${n}`}
              onClick={e => { e.preventDefault(); onCite(n) }}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                minWidth: narrow ? 32 : 24, minHeight: narrow ? 32 : 24, padding: '0 3px',
                margin: narrow ? '-4px -1px' : '0 -1px', verticalAlign: 'middle',
                fontSize: '0.75em', lineHeight: 1, color: C.accent, textDecoration: 'none', fontWeight: 600,
                borderRadius: 4,
              }}>[{n}]</a>
          ))}
        </span>
      )
    }
    return part
  })
}

export function MdList({ nodes, onCite, depth = 0 }) {
  // Grupper søsken av samme type (ul/ol) i hver sin liste.
  const groups = []
  for (const n of nodes) {
    const last = groups[groups.length - 1]
    if (last && last.kind === n.kind) last.nodes.push(n)
    else groups.push({ kind: n.kind, nodes: [n] })
  }
  return groups.map((g, gi) => {
    const List = g.kind
    return (
      <List key={gi} style={{ margin: depth ? '4px 0 0' : '0 0 10px', paddingLeft: 22, listStyleType: g.kind === 'ul' ? (depth ? 'circle' : 'disc') : undefined }}>
        {g.nodes.map((n, j) => (
          <li key={j} style={{ marginBottom: 4 }}>
            <MdInline text={n.text} onCite={onCite} />
            {n.children.length > 0 && <MdList nodes={n.children} onCite={onCite} depth={depth + 1} />}
          </li>
        ))}
      </List>
    )
  })
}

export function MdTable({ head, rows, onCite }) {
  const cell = { padding: '8px 12px 8px 0', verticalAlign: 'top', textAlign: 'left', borderBottom: `1px solid ${C.border}` }
  return (
    <div style={{ overflowX: 'auto', margin: '4px 0 14px' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14, lineHeight: 1.55 }}>
        {head && (
          <thead>
            <tr>{head.map((c, j) => (
              <th key={j} style={{ ...cell, verticalAlign: 'bottom', fontSize: 12.5, fontWeight: 600, color: C.textMute, borderBottom: `2px solid ${C.border}` }}>
                <MdInline text={c} onCite={onCite} />
              </th>
            ))}</tr>
          </thead>
        )}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => (
              <td key={j} style={{ ...cell, fontWeight: j === 0 && r.length > 1 ? 600 : 400, minWidth: j === 0 ? 110 : 160 }}>
                <MdInline text={c} onCite={onCite} />
              </td>
            ))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function MarkdownText({ text, onCite }) {
  const blocks = parseMarkdown(text)

  const hSize = { 1: 18, 2: 16, 3: 15, 4: 14 }
  return (
    <div style={{ fontSize: 15, lineHeight: 1.7, color: C.text }}>
      {blocks.map((b, i) => {
        if (b.t === 'h') return (
          <div key={i} style={{ fontSize: hSize[b.level], fontWeight: 600, margin: i ? '20px 0 6px' : '0 0 6px' }}>
            <MdInline text={b.text} onCite={onCite} />
          </div>
        )
        if (b.t === 'p') return <p key={i} style={{ margin: '0 0 10px' }}><MdInline text={b.text} onCite={onCite} /></p>
        if (b.t === 'table') return <MdTable key={i} head={b.head} rows={b.rows} onCite={onCite} />
        return <MdList key={i} nodes={b.nodes} onCite={onCite} />

      })}
    </div>
  )
}
