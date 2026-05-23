const V = {
  SUPPORTED:   { label: 'Supported',   color: 'var(--supported)',   bg: 'var(--supported-bg)',   border: 'var(--supported-border)'   },
  PARTIAL:     { label: 'Partial',     color: 'var(--partial)',     bg: 'var(--partial-bg)',     border: 'var(--partial-border)'     },
  UNSUPPORTED: { label: 'Unsupported', color: 'var(--unsupported)', bg: 'var(--unsupported-bg)', border: 'var(--unsupported-border)' },
  UNKNOWN:     { label: 'Unknown',     color: 'var(--unknown)',     bg: 'var(--unknown-bg)',     border: 'var(--unknown-border)'     },
}

export default function InsightCard({ insight, index }) {
  const v = V[insight.verdict] ?? V.UNKNOWN
  const confidence = insight.confidence_score != null ? Math.round(insight.confidence_score * 100) : null
  const domain = (() => { try { return new URL(insight.source_url).hostname.replace('www.', '') } catch { return insight.source_url } })()

  return (
    <div
      className="insight-card fade-slide-up"
      style={{
        animationDelay: `${index * 70}ms`,
        borderLeft: `4px solid ${insight.verdict ? v.color : 'var(--border-strong)'}`,
        transition: 'border-color 0.4s ease',
      }}
    >
      {/* Top row: theme label + verdict + confidence */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '10px 18px',
        background: insight.verdict ? v.bg : 'var(--bg-subtle)',
        borderBottom: '1px solid var(--border)',
      }}>
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 10,
          letterSpacing: '.13em',
          textTransform: 'uppercase',
          color: 'var(--text-muted)',
        }}>
          {insight.theme}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {!insight.verdict ? (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)', letterSpacing: '.1em', animation: 'pulseDot 1.4s ease-in-out infinite' }}>
              Verifying…
            </span>
          ) : (
            <>
              {confidence != null && insight.verdict !== 'UNKNOWN' && (
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: v.color, opacity: .8 }}>
                  {confidence}%
                </span>
              )}
              <span style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                fontWeight: 500,
                letterSpacing: '.1em',
                textTransform: 'uppercase',
                color: v.color,
              }}>
                {v.label}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Claim — the hero content, serif */}
      <div style={{ padding: '18px 20px 14px' }}>
        <p style={{
          fontFamily: 'var(--font-serif)',
          fontSize: 15,
          lineHeight: 1.75,
          color: 'var(--text)',
        }}>
          {insight.claim}
        </p>
      </div>

      {/* Verdict reason */}
      {insight.verdict_reason && (
        <div style={{ padding: '0 20px 16px' }}>
          <p style={{
            fontFamily: 'var(--font-sans)',
            fontSize: 13,
            lineHeight: 1.6,
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            paddingLeft: 12,
            borderLeft: '2px solid var(--border)',
          }}>
            {insight.verdict_reason}
          </p>
        </div>
      )}

      {/* Source footer */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 7,
        padding: '9px 20px',
        borderTop: '1px solid var(--border)',
        background: 'var(--bg-subtle)',
      }}>
        <svg width="11" height="11" viewBox="0 0 11 11" fill="none" style={{ color: 'var(--text-faint)', flexShrink: 0 }}>
          <path d="M4.5 2H2a1 1 0 00-1 1v6a1 1 0 001 1h6a1 1 0 001-1V6.5M6.5 1H10m0 0v3.5M10 1L4.75 6.25" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <a
          href={insight.source_url}
          target="_blank"
          rel="noopener noreferrer"
          style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          onMouseEnter={e => e.target.style.color = 'var(--accent)'}
          onMouseLeave={e => e.target.style.color = 'var(--text-muted)'}
        >
          {domain}
        </a>
      </div>
    </div>
  )
}
