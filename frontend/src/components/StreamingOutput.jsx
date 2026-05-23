import { useEffect, useRef } from 'react'

/* ── Inline markdown: bold, italic, code ── */
function Inline({ text }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g)
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**'))
          return <strong key={i}>{p.slice(2, -2)}</strong>
        if (p.startsWith('*') && p.endsWith('*'))
          return <em key={i}>{p.slice(1, -1)}</em>
        if (p.startsWith('`') && p.endsWith('`'))
          return (
            <code key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.88em', background: 'var(--bg-subtle)', padding: '1px 5px', borderRadius: 3 }}>
              {p.slice(1, -1)}
            </code>
          )
        return p
      })}
    </>
  )
}

/* ── Block markdown renderer ── */
function Markdown({ text, isStreaming }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const out = []
  let listItems = []
  let listOrdered = false
  let key = 0

  const flush = () => {
    if (!listItems.length) return
    const Tag = listOrdered ? 'ol' : 'ul'
    out.push(
      <Tag key={key++} style={{ margin: '8px 0 8px 22px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {listItems.map((item, j) => (
          <li key={j} style={{ fontFamily: 'var(--font-serif)', fontSize: 15, lineHeight: 1.85, color: 'var(--text)' }}>
            <Inline text={item} />
          </li>
        ))}
      </Tag>
    )
    listItems = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const last = i === lines.length - 1

    if (/^#{4}\s/.test(line)) {
      flush()
      out.push(<h4 key={key++} style={{ fontFamily: 'var(--font-serif)', fontSize: 14, fontWeight: 700, color: 'var(--text)', margin: '18px 0 4px', textTransform: 'uppercase', letterSpacing: '.04em' }}><Inline text={line.replace(/^#{4}\s/, '')} /></h4>)
    } else if (/^#{3}\s/.test(line)) {
      flush()
      out.push(<h3 key={key++} style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 700, color: 'var(--text)', margin: '22px 0 6px', lineHeight: 1.3 }}><Inline text={line.replace(/^#{3}\s/, '')} /></h3>)
    } else if (/^#{2}\s/.test(line)) {
      flush()
      out.push(<h2 key={key++} style={{ fontFamily: 'var(--font-serif)', fontSize: 19, fontWeight: 700, color: 'var(--text)', margin: '28px 0 8px', lineHeight: 1.3 }}><Inline text={line.replace(/^#{2}\s/, '')} /></h2>)
    } else if (/^#{1}\s/.test(line)) {
      flush()
      out.push(<h1 key={key++} style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 700, color: 'var(--text)', margin: '32px 0 10px', lineHeight: 1.2 }}><Inline text={line.replace(/^#{1}\s/, '')} /></h1>)
    } else if (/^[-*] /.test(line)) {
      if (listOrdered) flush()
      listOrdered = false
      listItems.push(line.slice(2))
    } else if (/^\d+\. /.test(line)) {
      if (!listOrdered) flush()
      listOrdered = true
      listItems.push(line.replace(/^\d+\. /, ''))
    } else if (/^---+$/.test(line.trim())) {
      flush()
      out.push(<hr key={key++} style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '18px 0' }} />)
    } else if (line.trim() === '') {
      flush()
      if (out.length) out.push(<div key={key++} style={{ height: 8 }} />)
    } else {
      flush()
      out.push(
        <p key={key++} style={{ fontFamily: 'var(--font-serif)', fontSize: 15, lineHeight: 1.9, color: 'var(--text)' }}>
          <Inline text={line} />
          {last && isStreaming && (
            <span style={{ display: 'inline-block', width: 2, height: 16, background: 'var(--accent)', marginLeft: 3, verticalAlign: 'text-bottom', borderRadius: 1, animation: 'cursorBlink 1.1s step-end infinite' }} />
          )}
        </p>
      )
    }
  }

  flush()

  if (isStreaming && out.length > 0) {
    const lastLine = lines[lines.length - 1] ?? ''
    if (lastLine.trim() === '' || /^[-*\d]/.test(lastLine)) {
      out.push(<span key={key++} style={{ display: 'inline-block', width: 2, height: 16, background: 'var(--accent)', borderRadius: 1, animation: 'cursorBlink 1.1s step-end infinite' }} />)
    }
  }

  return <>{out}</>
}

/* ── Component ── */
export default function StreamingOutput({ text, isStreaming }) {
  const bodyRef = useRef(null)

  useEffect(() => {
    if (isStreaming && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight
    }
  }, [text, isStreaming])

  const wordCount = text.trim().split(/\s+/).filter(Boolean).length

  return (
    <div className="fade-in" style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-raised)' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 22px', borderBottom: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isStreaming && (
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent)', flexShrink: 0, animation: 'pulseDot 1.4s ease-in-out infinite' }} />
          )}
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '.15em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
            {isStreaming ? 'Live Intelligence Briefing' : 'Intelligence Briefing'}
          </span>
        </div>
        {wordCount > 0 && (
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-faint)' }}>
            {wordCount} words
          </span>
        )}
      </div>

      {/* Body */}
      <div ref={bodyRef} style={{ padding: '28px 32px', minHeight: 200, maxHeight: '65vh', overflowY: 'auto' }}>
        {text
          ? <Markdown text={text} isStreaming={isStreaming} />
          : <span style={{ display: 'inline-block', width: 2, height: 16, background: 'var(--accent)', borderRadius: 1, animation: 'cursorBlink 1.1s step-end infinite' }} />
        }
      </div>

      {/* Footer */}
      {!isStreaming && text && (
        <div style={{ padding: '10px 22px', borderTop: '1px solid var(--border)', background: 'var(--bg-subtle)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <svg width="11" height="11" viewBox="0 0 11 11" fill="none" style={{ color: 'var(--supported)', flexShrink: 0 }}>
            <path d="M1.5 5.5l3 3 5-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', letterSpacing: '.1em', textTransform: 'uppercase' }}>
            Briefing complete — verified insights below
          </span>
        </div>
      )}
    </div>
  )
}
