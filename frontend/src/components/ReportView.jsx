import InsightCard from './InsightCard'

function groupByTheme(insights) {
  return insights.reduce((acc, insight) => {
    const key = insight.theme || 'General'
    if (!acc[key]) acc[key] = []
    acc[key].push(insight)
    return acc
  }, {})
}

export default function ReportView({ result }) {
  const { insights, failed_urls, urls, topics, role, created_at } = result

  // Exec: top 5 supported/partial by confidence. PM: all insights.
  const visibleInsights = role === 'exec'
    ? [...insights]
        .filter(i => i.verdict !== 'UNSUPPORTED')
        .sort((a, b) => (b.confidence_score ?? 0) - (a.confidence_score ?? 0))
        .slice(0, 5)
    : insights

  const grouped = groupByTheme(visibleInsights)

  const counts = visibleInsights.reduce((acc, i) => {
    const v = i.verdict || 'UNKNOWN'
    acc[v] = (acc[v] || 0) + 1
    return acc
  }, {})

  const date = new Date(created_at).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })

  return (
    <div className="fade-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>
      {/* Meta strip */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
        padding: '14px 18px',
        background: 'var(--bg-subtle)',
        border: '1px solid var(--border)',
        borderRadius: 6,
      }}>
        {/* Topics */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, flex: 1 }}>
          {topics.map(t => (
            <span key={t} style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 4, padding: '2px 9px' }}>
              {t}
            </span>
          ))}
        </div>

        {/* Verdict tally */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {counts.SUPPORTED > 0 && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--supported)' }}>✓ {counts.SUPPORTED}</span>
          )}
          {counts.PARTIAL > 0 && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--partial)' }}>~ {counts.PARTIAL}</span>
          )}
          {counts.UNSUPPORTED > 0 && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--unsupported)' }}>✗ {counts.UNSUPPORTED}</span>
          )}
          <span style={{ width: 1, height: 14, background: 'var(--border)', display: 'inline-block' }} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '.1em' }}>
            {role === 'pm' ? 'PM View' : 'Exec View'}
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)' }}>{date}</span>
        </div>
      </div>

      {/* Sources */}
      {urls?.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {urls.map(url => {
            const domain = (() => { try { return new URL(url).hostname.replace('www.', '') } catch { return url } })()
            return (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontFamily: 'var(--font-mono)', fontSize: 10,
                  color: 'var(--text-faint)', background: 'var(--bg-raised)',
                  border: '1px solid var(--border)', borderRadius: 4,
                  padding: '3px 9px', textDecoration: 'none',
                  transition: 'color .15s, border-color .15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.color = 'var(--accent)'; e.currentTarget.style.borderColor = 'var(--accent-border)' }}
                onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-faint)'; e.currentTarget.style.borderColor = 'var(--border)' }}
              >
                {domain}
              </a>
            )
          })}
        </div>
      )}

      {/* Section header */}
      {insights.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 4 }}>
              Verified Insights
            </p>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 700, color: 'var(--text)', lineHeight: 1.2 }}>
              Claims Grouped by Theme
            </h2>
          </div>
        </div>
      )}

      {/* Insight sections */}
      {Object.entries(grouped).map(([theme, items]) => (
        <section key={theme}>
          {/* Theme heading */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
            <h3 style={{
              fontFamily: 'var(--font-serif)',
              fontSize: 17,
              fontWeight: 700,
              color: 'var(--text)',
              flexShrink: 0,
            }}>
              {theme}
            </h3>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)', flexShrink: 0 }}>
              {items.length} insight{items.length !== 1 ? 's' : ''}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {items.map((insight, i) => (
              <InsightCard key={i} insight={insight} index={i} />
            ))}
          </div>
        </section>
      ))}

      {/* Failed URLs */}
      {failed_urls?.length > 0 && (
        <section>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
            <h3 style={{ fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 600, color: 'var(--partial)', flexShrink: 0 }}>
              Failed to Fetch
            </h3>
            <div style={{ flex: 1, height: 1, background: 'var(--partial-border)' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {failed_urls.map(url => (
              <div key={url} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px', background: 'var(--partial-bg)', border: '1px solid var(--partial-border)', borderRadius: 5 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--partial)' }}>✗</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {insights.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <p style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontStyle: 'italic', color: 'var(--text-muted)' }}>No insights extracted.</p>
          <p style={{ fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--text-faint)', marginTop: 6 }}>The model found no claims relevant to your focus topics.</p>
        </div>
      )}
    </div>
  )
}
