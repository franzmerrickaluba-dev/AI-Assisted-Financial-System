import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import { CurrentUserAvatar } from '../../../components/ProfileAvatar'
import './mismatch_checks.css'

type QueueItem = {
  id: number
  document_id: number
  label: string
  vendor: string
  received_at?: string | null
  priority: 'High' | 'Medium' | 'Low'
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED'
  confidence: number
  missing_fields: string[]
  missing_count: number
  suggested_source: string
  notes?: string | null
  active: boolean
}

type FieldRecord = {
  field_name: string
  extracted_value: string
  corrected_value?: string | null
  confidence?: number | null
}

type MissingFieldAlertDetail = {
  alert: QueueItem & {
    created_at?: string | null
    updated_at?: string | null
  }
  document: {
    id: number
    filename: string
    folder?: string | null
    created_at?: string | null
  }
  document_fields: FieldRecord[]
}

function MissingFieldAlerts() {
  const location = useLocation()
  const QUEUE_ENDPOINT = 'http://localhost:8000/missing-field-alerts/queue'
  const DETAIL_ENDPOINT = 'http://localhost:8000/missing-field-alerts'
  const PREVIEW_ENDPOINT = 'http://localhost:8000/preview'

  const [queue, setQueue] = useState<QueueItem[]>([])
  const [queueStatus, setQueueStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [selectedAlertId, setSelectedAlertId] = useState<number | null>(null)
  const [detailStatus, setDetailStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  )
  const [detail, setDetail] = useState<MissingFieldAlertDetail | null>(null)
  const [actionStatus, setActionStatus] = useState<'idle' | 'saving'>('idle')

  const openCount = useMemo(
    () => queue.filter((item) => item.status !== 'RESOLVED').length,
    [queue]
  )
  const highPriorityCount = useMemo(
    () => queue.filter((item) => item.priority === 'High' && item.status !== 'RESOLVED').length,
    [queue]
  )

  const selectedQueueItem =
    queue.find((item) => item.id === selectedAlertId) ?? null

  const getFieldValue = (fields: FieldRecord[], name: string) => {
    const field = fields.find((item) => item.field_name === name)
    return field?.corrected_value || field?.extracted_value || 'Not found'
  }

  const formatReceivedAt = (value?: string | null) => {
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
        throw new Error('Failed to load missing field alerts queue')
      }
      const data = await response.json()
      const items: QueueItem[] = data.queue || []
      const params = new URLSearchParams(location.search)
      const requestedAlertId = Number(params.get('alertId') || '')
      const hasRequestedAlert = Number.isFinite(requestedAlertId)
        ? items.some((item) => item.id === requestedAlertId)
        : false
      setQueue(items)
      setSelectedAlertId((current) => {
        if (hasRequestedAlert) return requestedAlertId
        if (current && items.some((item) => item.id === current)) {
          return current
        }
        return items[0]?.id ?? null
      })
      setQueueStatus('ready')
    } catch {
      setQueueStatus('error')
    }
  }

  useEffect(() => {
    loadQueue()
  }, [location.search])

  useEffect(() => {
    if (!selectedAlertId) {
      setDetail(null)
      setDetailStatus('idle')
      return
    }

    const loadDetail = async () => {
      try {
        setDetailStatus('loading')
        const response = await fetch(`${DETAIL_ENDPOINT}/${selectedAlertId}`)
        if (!response.ok) {
          throw new Error('Failed to load missing field alert detail')
        }
        const data = await response.json()
        setDetail(data)
        setDetailStatus('ready')
      } catch {
        setDetailStatus('error')
      }
    }

    loadDetail()
  }, [selectedAlertId])

  const updateStatus = async (status: QueueItem['status']) => {
    if (!selectedAlertId) return
    try {
      setActionStatus('saving')
      const response = await fetch(`${DETAIL_ENDPOINT}/${selectedAlertId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          notes:
            status === 'RESOLVED'
              ? 'Resolved from the missing field alerts workspace.'
              : 'Marked as in review from the missing field alerts workspace.',
        }),
      })
      if (!response.ok) {
        throw new Error('Failed to update missing field alert status')
      }
      const data = await response.json()
      setDetail(data)
      setDetailStatus('ready')
      await loadQueue()
    } catch {
      setDetailStatus('error')
    } finally {
      setActionStatus('idle')
    }
  }

  const resolvedHistory = queue.filter((item) => item.status === 'RESOLVED').slice(0, 2)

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
            <h1>Missing Field Alerts</h1>
          </div>
          <div className="mismatch-status-panel">
            <span className="mismatch-status-label">Live Status Summary</span>
            <div className="mismatch-status-pills">
              <span className="mismatch-pill danger">{openCount} Open</span>
              <span className="mismatch-pill neutral">{highPriorityCount} High Priority</span>
            </div>
          </div>
        </header>

        <div className="mismatch-grid">
          <section className="mismatch-column mismatch-left">
            <div className="mismatch-card">
              <div className="mismatch-card-header">
                <h3>Alert Queue</h3>
                <button type="button" className="mismatch-icon-button soft" aria-label="Filter list">
                  <span className="material-symbols-outlined">filter_list</span>
                </button>
              </div>
              <div className="mismatch-queue">
                {queueStatus === 'loading' && (
                  <div className="queue-empty-state">Loading missing field alerts from backend...</div>
                )}
                {queueStatus === 'error' && (
                  <div className="queue-empty-state">Unable to load missing field alerts right now.</div>
                )}
                {queueStatus === 'ready' && queue.length === 0 && (
                  <div className="queue-empty-state">No missing field alerts found.</div>
                )}

                {queue.map((item) => (
                  <article
                    key={item.id}
                    className={`queue-item ${item.active ? 'is-alert' : 'is-muted'} ${
                      selectedAlertId === item.id ? 'is-selected' : ''
                    }`}
                    onClick={() => setSelectedAlertId(item.id)}
                  >
                    {item.active && <span className="queue-accent" aria-hidden="true" />}
                    <div className="queue-item-header">
                      <span className="queue-id">{item.label}</span>
                      <span className={`queue-badge ${item.active ? 'alert' : 'muted'}`}>
                        {item.priority}
                      </span>
                    </div>
                    <p className="queue-context">{item.vendor}</p>
                    <div className="queue-item-footer">
                      <strong>{item.missing_count} Fields Missing</strong>
                      {item.active && (
                        <span className="material-symbols-outlined queue-arrow">arrow_forward_ios</span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <div className="mismatch-ai-card">
              <div className="mismatch-ai-header">
                <div className="mismatch-ai-icon">
                  <span className="material-symbols-outlined">auto_awesome</span>
                </div>
                <div>
                  <h3>Luminary Intel</h3>
                  <p>Auto Remediation Insight</p>
                </div>
              </div>
              <p className="mismatch-ai-copy">
                {detail?.alert
                  ? `Detected ${detail.alert.missing_count} missing field(s) for ${detail.alert.vendor}.`
                  : 'Select an alert to view remediation insights.'}
              </p>
              <div className="mismatch-ai-progress" aria-hidden="true">
                <span style={{ width: '76%' }} />
              </div>
              <button type="button" className="mismatch-ai-button">
                Generate Field Recovery Plan
              </button>
            </div>
          </section>

          <section className="mismatch-column mismatch-main">
            <div className="workspace-card">
              <div className="workspace-header">
                <div>
                  <h2>Alert Workspace</h2>
                  <div className="workspace-substatus">
                    <span className="status-dot" aria-hidden="true" />
                    <p>
                      {detail?.alert
                        ? `Reviewing ${detail.alert.label} from ${detail.alert.vendor}`
                        : 'Select an alert to begin review'}
                    </p>
                  </div>
                </div>
                <div className="workspace-actions">
                  <button
                    type="button"
                    className="workspace-button ghost"
                    disabled={!detail || actionStatus === 'saving'}
                    onClick={() => updateStatus('IN_REVIEW')}
                  >
                    Mark In Review
                  </button>
                  <button
                    type="button"
                    className="workspace-button solid"
                    disabled={!detail || actionStatus === 'saving'}
                    onClick={() => updateStatus('RESOLVED')}
                  >
                    Resolve Alert
                  </button>
                </div>
              </div>

              {detailStatus === 'loading' && (
                <div className="workspace-empty-state">Loading missing field alert detail...</div>
              )}
              {detailStatus === 'error' && (
                <div className="workspace-empty-state">Unable to load the selected alert.</div>
              )}
              {detailStatus === 'ready' && detail && (
                <>
                  <div className="workspace-columns">
                    <section className="doc-panel">
                      <div className="doc-panel-banner dark">
                        <span>Document Context</span>
                        <span className="material-symbols-outlined">description</span>
                      </div>
                      <div className="doc-panel-body">
                        <div className="field-list">
                          <div className="field-row">
                            <span>Document ID</span>
                            <strong>{detail.alert.label}</strong>
                          </div>
                          <div className="field-row">
                            <span>Vendor</span>
                            <strong>{detail.alert.vendor}</strong>
                          </div>
                          <div className="field-row">
                            <span>Received</span>
                            <strong>{formatReceivedAt(detail.document.created_at)}</strong>
                          </div>
                          <div className="field-row highlight error">
                            <span>Current Status</span>
                            <strong>{detail.alert.status}</strong>
                          </div>
                        </div>
                        <div className="doc-image-frame">
                          <img
                            src={`${PREVIEW_ENDPOINT}/${detail.document.id}`}
                            alt={detail.document.filename}
                          />
                        </div>
                      </div>
                    </section>

                    <section className="doc-panel">
                      <div className="doc-panel-banner violet">
                        <span>Missing Fields</span>
                        <span className="material-symbols-outlined">warning</span>
                      </div>
                      <div className="doc-panel-body violet-tint">
                        <div className="comparison-field-list">
                          {detail.alert.missing_fields.length === 0 && (
                            <div className="comparison-field-row">
                              <span>Required Fields</span>
                              <strong>Complete</strong>
                            </div>
                          )}
                          {detail.alert.missing_fields.map((field) => (
                            <div key={field} className="comparison-field-row">
                              <span>{field}</span>
                              <strong>Missing</strong>
                            </div>
                          ))}
                        </div>
                        <div className="variance-card">
                          <div className="variance-card-header">
                            <span className="material-symbols-outlined">psychology</span>
                            <h4>Suggested Source</h4>
                          </div>
                          <p>{detail.alert.suggested_source}</p>
                        </div>

                        <div className="variance-card">
                          <div className="variance-card-header">
                            <span className="material-symbols-outlined">info</span>
                            <h4>Extractor Notes</h4>
                          </div>
                          <p>{detail.alert.notes || 'No notes saved for this alert.'}</p>
                        </div>
                      </div>
                    </section>
                  </div>

                  <footer className="workspace-footer">
                    <div className="workspace-metrics">
                      <div className="workspace-metric error">
                        <span className="metric-dot" aria-hidden="true" />
                        <strong>{detail.alert.missing_count} Required Fields Missing</strong>
                      </div>
                      <div className="workspace-metric primary">
                        <span className="metric-dot" aria-hidden="true" />
                        <strong>
                          Confidence: {Math.round((detail.alert.confidence || 0) * 100)}%
                        </strong>
                      </div>
                    </div>
                    <div className="workspace-history">
                      <span className="material-symbols-outlined">history</span>
                      <span>{detail.alert.status} alert record</span>
                    </div>
                  </footer>

                  <div className="variance-card" style={{ marginTop: 20 }}>
                    <div className="variance-card-header">
                      <span className="material-symbols-outlined">fact_check</span>
                      <h4>Extracted Fields Snapshot</h4>
                    </div>
                    <p>
                      Vendor: <strong>{getFieldValue(detail.document_fields, 'Vendor')}</strong> | Date:{' '}
                      <strong>{getFieldValue(detail.document_fields, 'Document Date')}</strong> | Amount:{' '}
                      <strong>{getFieldValue(detail.document_fields, 'Amount')}</strong> | Reference:{' '}
                      <strong>{getFieldValue(detail.document_fields, 'Reference')}</strong>
                    </p>
                  </div>
                </>
              )}

              {detailStatus === 'idle' && !selectedQueueItem && (
                <div className="workspace-empty-state">
                  No active alert selected. Choose one from the queue to continue.
                </div>
              )}
            </div>
          </section>
        </div>

        <section className="mismatch-bottom-grid">
          <div className="mismatch-card compact">
            <h4>Recent Resolutions</h4>
            <div className="resolution-list">
              {resolvedHistory.length === 0 && <div className="queue-empty-state">No recent resolutions yet.</div>}
              {resolvedHistory.map((item) => (
                <div key={`${item.id}-${item.label}`} className="resolution-item">
                  <span className="resolution-dot primary" aria-hidden="true" />
                  <div>
                    <p>{item.label} Resolved</p>
                    <span>{item.notes || 'Resolved from missing field workflow.'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mismatch-card optimization-card">
            <div className="optimization-copy">
              <div className="optimization-label">
                <span className="material-symbols-outlined">settings_suggest</span>
                <h4>Policy Recommendation</h4>
              </div>
              <p>
                Similar documents from <strong>{detail?.alert.vendor || 'this vendor'}</strong> are missing
                header-level metadata. Consider adding a vendor-specific OCR template to reduce manual review.
              </p>
            </div>
            <div className="optimization-actions">
              <button type="button" className="workspace-button ghost">
                Keep Current Policy
              </button>
              <button type="button" className="workspace-button dark">
                Apply Recommendation
              </button>
            </div>
          </div>
        </section>
      </section>
    </main>
  )
}

export default MissingFieldAlerts
