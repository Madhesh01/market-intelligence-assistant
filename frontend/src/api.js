// ?? (not ||) so empty string "" is a valid value — used in Docker where nginx
// proxies /analyze, /runs etc. to the backend container (same-origin, no CORS needed)
const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

export async function fetchRuns() {
  const res = await fetch(`${API_BASE}/runs`)
  if (!res.ok) throw new Error('Failed to fetch runs')
  return res.json()
}

export async function deleteRun(runId) {
  const res = await fetch(`${API_BASE}/runs/${runId}`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to delete run')
}

export async function fetchRun(runId) {
  const res = await fetch(`${API_BASE}/runs/${runId}`)
  if (!res.ok) throw new Error('Run not found')
  return res.json()
}

export async function streamAnalysis({ topics, urls, role, onToken, onInsights, onVerdict, onDone, onError }) {
  const res = await fetch(`${API_BASE}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topics, urls, role }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }))
    throw new Error(err.detail || 'Analysis failed')
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const jsonStr = line.slice(6).trim()
      if (!jsonStr) continue
      try {
        const event = JSON.parse(jsonStr)
        if (event.type === 'token') onToken(event.content)
        else if (event.type === 'insights') onInsights(event)
        else if (event.type === 'verdict') onVerdict(event.index, event.insight)
        else if (event.type === 'done') onDone(event.run_id, event.created_at)
        else if (event.type === 'error') onError(new Error(event.message))
      } catch {
        // skip malformed SSE line
      }
    }
  }
}
