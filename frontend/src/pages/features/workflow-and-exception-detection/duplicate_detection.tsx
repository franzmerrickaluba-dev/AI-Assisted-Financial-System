
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import { CurrentUserAvatar } from '../../../components/ProfileAvatar'
import './mismatch_checks.css'

type DuplicateDoc = {
  id: number
  created_at?: string | null
}

type DuplicateGroup = {
  filename: string
  folder: string
  count: number
  latest_at?: string | null
  documents: DuplicateDoc[]
}

type DuplicateQueue = {
  payment: DuplicateGroup[]
  disbursement: DuplicateGroup[]
  other: DuplicateGroup[]
  total: number
}

function DuplicateDetection() {
  const QUEUE_ENDPOINT = 'http://localhost:8000/duplicate-detection/queue'
  const DELETE_ENDPOINT = 'http://localhost:8000/uploads'

  const [queue, setQueue] = useState<DuplicateQueue | null>(null)
  const [queueStatus, setQueueStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [deletingIds, setDeletingIds] = useState<Set<number>>(() => new Set())

  const totalDuplicates = useMemo(() => queue?.total ?? 0, [queue])

  const formatDateTime = (value?: string | null) => {
    if (!value) return 'Not available'
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return value
    return parsed.toLocaleString()
  }

  const loadQueue = async () => {
    try {
      setQueueStatus('loading')
      const response = await fetch(QUEUE_ENDPOINT)
      if (!response.ok) {
        throw new Error('Failed to load duplicate detection queue')
      }
      const data = await response.json()
      setQueue((data?.queue as DuplicateQueue) ?? { payment: [], disbursement: [], other: [], total: 0 })
      setQueueStatus('ready')
    } catch {
      setQueueStatus('error')
    }
  }

  useEffect(() => {
    loadQueue()
  }, [])

  const deleteUpload = async (docId: number) => {
    const shouldDelete = window.confirm('Delete this uploaded file? This cannot be undone.')
    if (!shouldDelete) return

    setDeletingIds((current) => {
      const next = new Set(current)
      next.add(docId)
      return next
    })

    try {
      const response = await fetch(`${DELETE_ENDPOINT}/${docId}`, { method: 'DELETE' })
      if (!response.ok) {
        throw new Error('Failed to delete upload')
      }
      await loadQueue()
    } catch {
      // Keep UI responsive even if delete fails.
      await loadQueue()
    } finally {
      setDeletingIds((current) => {
        const next = new Set(current)
        next.delete(docId)
        return next
      })
    }
  }

  const renderGroupTable = (groups: DuplicateGroup[], emptyMessage: string) => {
    if (queueStatus === 'loading') {
      return <div className="queue-empty-state">Loading duplicate uploads from backend...</div>
    }
    if (queueStatus === 'error') {
      return <div className="queue-empty-state">Unable to load duplicate uploads right now.</div>
    }
    if (queueStatus === 'ready' && groups.length === 0) {
      return <div className="queue-empty-state">{emptyMessage}</div>
    }

    return (
      <div className="duplicate-table-wrap">
        <table className="duplicate-table">
          <thead>
            <tr>
              <th>Filename</th>
              <th>Type</th>
              <th>Uploaded</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {groups.flatMap((group) =>
              (group.documents || []).map((doc, idx) => (
                <tr key={`${group.folder}-${group.filename}-${doc.id}`}> 
                  <td className="duplicate-filename">
                    {idx === 0 ? group.filename : ''}
                    {idx === 0 && group.count > 1 && (
                      <span className="duplicate-count">({group.count})</span>
                    )}
                  </td>
                  <td>{group.folder}</td>
                  <td>{formatDateTime(doc.created_at || group.latest_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="duplicate-trash"
                      aria-label={`Delete ${group.filename}`}
                      disabled={deletingIds.has(doc.id)}
                      onClick={() => deleteUpload(doc.id)}
                    >
                      <span className="material-symbols-outlined">delete</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <main className="mismatch-checks">
      <header className="mismatch-topbar">
        <div className="mismatch-brand">
          <div className="mismatch-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="mismatch-brand-text">
            <span className="mismatch-brand-title">AIA2</span>
            <span className="mismatch-brand-subtitle">AI-Assisted Financial System</span>
          </div>
        </div>
        <nav className="mismatch-nav" aria-label="Primary">
          <Link to="/home">Home</Link>
          <Link to="/about">About</Link>
          <a href="#">Docs</a>
        </nav>
        <div className="mismatch-top-actions">
          <button type="button" className="mismatch-profile-button" aria-label="Profile">
            <CurrentUserAvatar className="mismatch-profile-dot" ariaLabel="Current user profile" />
          </button>
        </div>
      </header>

      <section className="mismatch-content">
        <header className="mismatch-page-header">
          <div>
            <span className="mismatch-eyebrow">Workflow and Exception Detection</span>
            <h1>Duplicate Detection</h1>
          </div>
          <div className="mismatch-status-panel">
            <span className="mismatch-status-label">Live Status Summary</span>
            <div className="mismatch-status-pills">
              <span className="mismatch-pill danger">{totalDuplicates} Duplicate File(s)</span>
            </div>
          </div>
        </header>

        <div className="mismatch-grid">
          <section className="mismatch-column mismatch-left">
            <div className="mismatch-card">
              <div className="mismatch-card-header">
                <h3>Payment Voucher</h3>
              </div>
              {renderGroupTable(queue?.payment ?? [], 'No duplicate payment vouchers found.')}
            </div>

            <div className="mismatch-card" style={{ marginTop: 18 }}>
              <div className="mismatch-card-header">
                <h3>Disbursement Voucher</h3>
              </div>
              {renderGroupTable(queue?.disbursement ?? [], 'No duplicate disbursement vouchers found.')}
            </div>
          </section>

          <section className="mismatch-column mismatch-main">
            <div className="workspace-card">
              <div className="workspace-header">
                <div>
                  <h2>Other Files</h2>
                  <div className="workspace-substatus">
                    <span className="status-dot" aria-hidden="true" />
                    <p>Duplicates outside of voucher folders.</p>
                  </div>
                </div>
              </div>
              <div style={{ padding: 18 }}>
                {renderGroupTable(queue?.other ?? [], 'No other duplicated uploads found.')}
              </div>
            </div>
          </section>
        </div>
      </section>
    </main>
  )
}

export default DuplicateDetection

