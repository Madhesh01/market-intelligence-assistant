import { useState } from 'react'

function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso)) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

function RunItem({ run, active, onSelect, onDelete }) {
  const [hovered, setHovered] = useState(false)

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'relative',
        borderLeft: `3px solid ${active ? 'var(--accent)' : 'transparent'}`,
        background: active ? 'var(--accent-bg)' : hovered ? 'var(--bg-subtle)' : 'none',
        transition: 'background .15s, border-color .15s',
      }}
    >
      <button
        onClick={() => onSelect(run.run_id)}
        style={{ width: '100%', padding: '11px 40px 11px 20px', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer' }}
      >
        <p style={{
          fontFamily: 'var(--font-sans)', fontSize: 13,
          fontWeight: active ? 600 : 400,
          color: active ? 'var(--accent)' : 'var(--text)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          marginBottom: 4, lineHeight: 1.3,
        }}>
          {run.topics.join(', ')}
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '.1em', textTransform: 'uppercase',
            color: active ? 'var(--accent)' : 'var(--text-faint)',
            background: active ? 'var(--accent-bg)' : 'var(--bg-subtle)',
            border: `1px solid ${active ? 'var(--accent-border)' : 'var(--border)'}`,
            borderRadius: 3, padding: '1px 6px',
          }}>
            {run.role === 'pm' ? 'PM' : 'Exec'}
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)' }}>
            {run.url_count} URL{run.url_count !== 1 ? 's' : ''}
          </span>
          <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)' }}>
            {timeAgo(run.created_at)}
          </span>
        </div>
      </button>

      {/* Delete — single click, visible on hover only */}
      {hovered && (
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(run.run_id) }}
          title="Delete run"
          style={{
            position: 'absolute', top: '50%', right: 10,
            transform: 'translateY(-50%)',
            background: 'none',
            border: '1px solid var(--border)',
            borderRadius: 4,
            width: 22, height: 22,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
            color: 'var(--text-faint)',
            fontSize: 14, lineHeight: 1,
            transition: 'border-color .15s, color .15s',
          }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--unsupported)'; e.currentTarget.style.color = 'var(--unsupported)' }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-faint)' }}
        >
          ×
        </button>
      )}
    </div>
  )
}

export default function RunHistory({ runs, activeRunId, onSelect, onDelete }) {
  if (runs.length === 0) {
    return (
      <div style={{ padding: '24px 20px', textAlign: 'center' }}>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--text-faint)' }}>No runs yet</p>
      </div>
    )
  }

  return (
    <div>
      <p style={{ padding: '14px 20px 8px', fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>
        History
      </p>
      {runs.map((run) => (
        <RunItem
          key={run.run_id}
          run={run}
          active={run.run_id === activeRunId}
          onSelect={onSelect}
          onDelete={onDelete}
        />
      ))}
    </div>
  )
}
