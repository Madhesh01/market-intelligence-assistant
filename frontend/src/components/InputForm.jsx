import { useState, useRef, useCallback } from 'react'

const SAMPLES = [
  {
    topics: ['AI code completion', 'developer productivity', 'IDE integration'],
    urls: 'https://github.blog/ai-and-ml/github-copilot/\nhttps://github.blog/ai-and-ml/github-copilot/under-the-hood-exploring-the-ai-models-powering-github-copilot/\nhttps://cursor.com/blog',
    role: 'pm',
  },
  {
    topics: ['CRM features', 'sales automation', 'HubSpot vs Salesforce'],
    urls: 'https://www.resonatehq.com/blog/hubspot-vs-salesforce-a-comprehensive-comparison\nhttps://prospeo.io/s/hubspot-vs-salesforce\nhttps://forecastio.ai/blog/hubspot-vs-salesforce',
    role: 'exec',
  },
  {
    topics: ['object storage pricing', 'zero egress fees', 'S3 alternative'],
    urls: 'https://blog.cloudflare.com/r2-ga/\nhttps://aws.amazon.com/s3/pricing/\nhttps://www.digitalapplied.com/blog/cloudflare-r2-vs-aws-s3-comparison',
    role: 'pm',
  },
  {
    topics: ['project management', 'issue tracking', 'team workflow'],
    urls: 'https://tech-insider.org/linear-vs-jira-2026/\nhttps://www.saaspricepulse.com/compare/linear-vs-jira\nhttps://monday.com/blog/rnd/linear-or-jira/',
    role: 'exec',
  },
  {
    topics: ['LLM API pricing', 'context window', 'model inference speed'],
    urls: 'https://www.cloudzero.com/blog/llm-api-pricing-comparison/\nhttps://www.morphllm.com/llm-api\nhttps://pecollective.com/blog/llm-pricing-comparison-2026/',
    role: 'pm',
  },
]

export default function InputForm({ onSubmit }) {
  const [topics, setTopics] = useState([])
  const [topicInput, setTopicInput] = useState('')
  const [urls, setUrls] = useState('')
  const [role, setRole] = useState('pm')
  const [loading, setLoading] = useState(false)
  const [sampleIdx, setSampleIdx] = useState(0)
  const inputRef = useRef(null)

  const loadSample = useCallback(() => {
    const s = SAMPLES[sampleIdx % SAMPLES.length]
    setTopics(s.topics)
    setUrls(s.urls)
    setRole(s.role)
    setTopicInput('')
    setSampleIdx(i => i + 1)
  }, [sampleIdx])

  const addTopic = useCallback((raw) => {
    const val = raw.trim().replace(/,+$/, '').trim()
    if (val && !topics.includes(val)) setTopics(p => [...p, val])
    setTopicInput('')
  }, [topics])

  const handleKeyDown = (e) => {
    if ((e.key === 'Enter' || e.key === ',') && topicInput.trim()) {
      e.preventDefault()
      addTopic(topicInput)
    } else if (e.key === 'Backspace' && !topicInput && topics.length > 0) {
      setTopics(p => p.slice(0, -1))
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const parsedUrls = urls.split('\n').map(u => u.trim()).filter(Boolean)
    if (!topics.length || !parsedUrls.length) return
    setLoading(true)
    try { await onSubmit({ topics, urls: parsedUrls, role }) }
    finally { setLoading(false) }
  }

  const isValid = topics.length > 0 && urls.trim().length > 0

  const roleOptions = [
    { value: 'pm',   label: 'Product Manager', sub: 'Full briefing · features & competitive signal' },
    { value: 'exec', label: 'Executive',        sub: '3–5 strategic takeaways · ranked by confidence' },
  ]

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Topics */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
          <label className="field-label" style={{ marginBottom: 0 }}>Focus Topics & Competitors</label>
          <button
            type="button"
            onClick={loadSample}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '.1em',
              color: 'var(--text-faint)', textDecoration: 'none',
              display: 'flex', alignItems: 'center', gap: 4, padding: '2px 0',
              transition: 'color .15s',
            }}
            onMouseEnter={e => e.currentTarget.style.color = 'var(--accent)'}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-faint)'}
          >
            ↺ load sample {sampleIdx % SAMPLES.length + 1}/{SAMPLES.length}
          </button>
        </div>
        <div
          className="tag-input-wrap"
          onClick={() => inputRef.current?.focus()}
        >
          {topics.map((t, i) => (
            <span key={i} className="tag-chip">
              {t}
              <button type="button" onClick={e => { e.stopPropagation(); setTopics(p => p.filter((_, j) => j !== i)) }}>×</button>
            </span>
          ))}
          <input
            ref={inputRef}
            value={topicInput}
            onChange={e => setTopicInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => topicInput.trim() && addTopic(topicInput)}
            placeholder={topics.length ? '' : 'Salesforce, HubSpot, CRM pricing…'}
            style={{ flex: 1, minWidth: 140, background: 'none', border: 'none', outline: 'none', fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--text)' }}
          />
        </div>
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)', marginTop: 5 }}>Press Enter or comma to add</p>
      </div>

      {/* URLs */}
      <div>
        <label className="field-label">Source URLs</label>
        <textarea
          className="field-input"
          value={urls}
          onChange={e => setUrls(e.target.value)}
          placeholder={'https://example.com/article-1\nhttps://example.com/article-2'}
          rows={4}
          style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
        />
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)', marginTop: 5 }}>One URL per line</p>
      </div>

      {/* Role */}
      <div>
        <label className="field-label">Summary Style</label>
        <div style={{ display: 'flex', gap: 10 }}>
          {roleOptions.map(({ value, label, sub }) => {
            const active = role === value
            return (
              <button
                key={value}
                type="button"
                onClick={() => setRole(value)}
                style={{
                  flex: 1,
                  padding: '11px 16px',
                  border: `1.5px solid ${active ? 'var(--text)' : 'var(--border)'}`,
                  borderRadius: 6,
                  background: active ? 'var(--text)' : 'var(--bg-raised)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all .15s',
                }}
              >
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 600, color: active ? 'var(--bg)' : 'var(--text)', marginBottom: 2 }}>{label}</p>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: active ? 'var(--bg-subtle)' : 'var(--text-faint)' }}>{sub}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Submit */}
      <button type="submit" disabled={!isValid || loading} className="btn-primary">
        {loading ? (
          <>
            <span style={{ width: 14, height: 14, border: '2px solid var(--bg-subtle)', borderTopColor: 'var(--bg)', borderRadius: '50%', animation: 'spin 0.75s linear infinite', display: 'inline-block' }} />
            Analyzing…
          </>
        ) : (
          <>
            Run Analysis
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M1 7h12M8 2l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </>
        )}
      </button>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </form>
  )
}
