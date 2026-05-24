import { useState, useEffect, useCallback } from 'react'
import InputForm from './components/InputForm'
import StreamingOutput from './components/StreamingOutput'
import ReportView from './components/ReportView'
import RunHistory from './components/RunHistory'
import { fetchRuns, fetchRun, deleteRun, streamAnalysis } from './api'

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.05 3.05l1.06 1.06M11.89 11.89l1.06 1.06M12.95 3.05l-1.06 1.06M4.11 11.89l-1.06 1.06" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M13.5 10A6 6 0 016 2.5a6 6 0 100 11 6 6 0 007.5-3.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
    </svg>
  )
}

export default function App() {
  const [dark, setDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  )
  const [phase, setPhase] = useState('idle') // idle | streaming | judging | done | error
  const [streamText, setStreamText] = useState('')
  const [result, setResult] = useState(null)
  const [runs, setRuns] = useState([])
  const [activeRunId, setActiveRunId] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }, [dark])

  const refreshRuns = useCallback(() => {
    fetchRuns().then(setRuns).catch(console.error)
  }, [])

  useEffect(() => { refreshRuns() }, [refreshRuns])

  const handleAnalyze = useCallback(async ({ topics, urls, role }) => {
    setPhase('streaming')
    setStreamText('')
    setResult(null)
    setError(null)
    setActiveRunId(null)
    try {
      await streamAnalysis({
        topics, urls, role,
        onToken: (t) => setStreamText((p) => p + t),
        onInsights: (ev) => {
          setResult({
            topics: ev.topics,
            role: ev.role,
            urls: ev.urls || [],
            failed_urls: ev.failed_urls,
            insights: ev.insights,
            run_id: null,
            created_at: null,
            summary: '',
          })
          setPhase('judging')
        },
        onVerdict: (index, insight) => {
          setResult((prev) => {
            if (!prev) return prev
            const insights = [...prev.insights]
            insights[index] = insight
            return { ...prev, insights }
          })
        },
        onDone: (run_id, created_at) => {
          setActiveRunId(run_id)
          setResult((prev) => prev ? { ...prev, run_id, created_at } : prev)
          setPhase('done')
          refreshRuns()
        },
        onError: (err) => { setError(err.message); setPhase('error') },
      })
    } catch (err) {
      setError(err.message)
      setPhase('error')
    }
  }, [refreshRuns])

  const handleSelectRun = useCallback(async (runId) => {
    setActiveRunId(runId)
    setPhase('done')
    setStreamText('')
    setError(null)
    setResult(null)
    try {
      const data = await fetchRun(runId)
      setResult(data)
      setStreamText(data.summary || '')
    } catch {
      setError('Failed to load run')
    }
  }, [])

  const handleDeleteRun = useCallback(async (runId) => {
    // Optimistic: remove from UI immediately, restore on failure
    setRuns(prev => prev.filter(r => r.run_id !== runId))
    if (activeRunId === runId) {
      setPhase('idle')
      setStreamText('')
      setResult(null)
      setError(null)
      setActiveRunId(null)
    }
    try {
      await deleteRun(runId)
    } catch (err) {
      console.error('Delete failed:', err)
      refreshRuns()
    }
  }, [activeRunId, refreshRuns])

  const handleNewRun = useCallback(() => {
    setPhase('idle')
    setStreamText('')
    setResult(null)
    setError(null)
    setActiveRunId(null)
  }, [])

  return (
    <div style={{ display: 'flex', height: '100%', background: 'var(--bg)' }}>
      {/* ── Sidebar ── */}
      <aside style={{
        width: 'var(--sidebar)',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid var(--border)',
        background: 'var(--bg-raised)',
      }}>
        {/* Logo + theme toggle */}
        <div style={{ padding: '18px 20px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 28, height: 28, background: 'var(--text)', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <span style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', color: 'var(--bg)', fontSize: 13, fontWeight: 700, lineHeight: 1 }}>M</span>
            </div>
            <div>
              <p style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 13, color: 'var(--text)', lineHeight: 1 }}>Market Intel</p>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-faint)', letterSpacing: '.1em', textTransform: 'uppercase', marginTop: 2 }}>Intelligence Platform</p>
            </div>
          </div>
          <button
            onClick={() => setDark(d => !d)}
            style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 5, padding: '5px 7px', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', transition: 'border-color .15s, color .15s' }}
            onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--border-strong)'}
            onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
            title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {dark ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>

        {/* New analysis */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
          <button
            onClick={handleNewRun}
            style={{
              width: '100%',
              padding: '8px 12px',
              background: 'none',
              border: '1.5px solid var(--border)',
              borderRadius: 5,
              fontFamily: 'var(--font-sans)',
              fontSize: 13,
              fontWeight: 500,
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              transition: 'border-color .15s, color .15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)' }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            New Analysis
          </button>
        </div>

        {/* History */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <RunHistory runs={runs} activeRunId={activeRunId} onSelect={handleSelectRun} onDelete={handleDeleteRun} />
        </div>

        {/* Status */}
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <div className="dot-pulse" style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--supported)', flexShrink: 0 }} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-faint)', letterSpacing: '.12em', textTransform: 'uppercase' }}>System Ready</span>
        </div>
      </aside>

      {/* ── Main ── */}
      <main style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {phase === 'idle' && (
          <div className="fade-slide-up" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 40px' }}>
            <div style={{ width: '100%', maxWidth: 620 }}>
              <div style={{ marginBottom: 36 }}>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '.2em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 12 }}>
                  Intelligence Brief
                </p>
                <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 38, fontWeight: 700, color: 'var(--text)', lineHeight: 1.2, marginBottom: 14 }}>
                  Market Analysis,<br />
                  <span style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>Grounded & Verified.</span>
                </h1>
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--text-muted)', lineHeight: 1.7, maxWidth: 460 }}>
                  Submit competitor URLs and focus topics. Claims are automatically extracted and verified against their sources.
                </p>
              </div>
              <InputForm onSubmit={handleAnalyze} />
            </div>
          </div>
        )}

        {(phase === 'streaming' || phase === 'judging' || phase === 'done' || phase === 'error') && (
          <div style={{ maxWidth: 820, width: '100%', margin: '0 auto', padding: '40px 40px 60px' }}>
            {/* Page header */}
            <div className="fade-in" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 32, paddingBottom: 20, borderBottom: '1px solid var(--border)' }}>
              <div>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '.18em', textTransform: 'uppercase', color: phase === 'streaming' ? 'var(--accent)' : 'var(--text-faint)', marginBottom: 6 }}>
                  {phase === 'streaming' ? '● Live Briefing' : phase === 'judging' ? '● Verifying Claims' : 'Analysis Report'}
                </p>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 700, color: 'var(--text)', lineHeight: 1.25 }}>
                  {phase === 'streaming' ? 'Briefing in Progress…' : phase === 'judging' ? 'Verifying Insights…' : 'Report Ready'}
                </h2>
                {(phase === 'done' || phase === 'judging') && result && (
                  <p style={{ fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>
                    {result.insights.length} insight{result.insights.length !== 1 ? 's' : ''} extracted{result.role === 'exec' ? ' · top 5 shown' : ''}
                    {result.failed_urls?.length > 0 && (
                      <span style={{ color: 'var(--partial)', marginLeft: 8 }}>· {result.failed_urls.length} URL{result.failed_urls.length !== 1 ? 's' : ''} failed</span>
                    )}
                  </p>
                )}
              </div>
              <button
                onClick={handleNewRun}
                style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 5, padding: '7px 14px', fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer', flexShrink: 0, marginTop: 4, transition: 'all .15s' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--text)'; e.currentTarget.style.color = 'var(--text)' }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)' }}
              >
                ← New Analysis
              </button>
            </div>

            {/* Streaming panel */}
            {(streamText || phase === 'streaming') && (
              <div style={{ marginBottom: 40 }}>
                <StreamingOutput text={streamText} isStreaming={phase === 'streaming'} />
              </div>
            )}

            {/* Error */}
            {phase === 'error' && (
              <div className="fade-slide-up" style={{ border: '1px solid var(--unsupported-border)', background: 'var(--unsupported-bg)', borderRadius: 6, padding: '16px 20px', color: 'var(--unsupported)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                ✗ {error || 'Analysis failed. Please retry.'}
              </div>
            )}

            {/* Results — show as soon as insights arrive, verdicts stream in */}
            {(phase === 'judging' || phase === 'done') && result && <ReportView result={result} />}
          </div>
        )}
      </main>
    </div>
  )
}
