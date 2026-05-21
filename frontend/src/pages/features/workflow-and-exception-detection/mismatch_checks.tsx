import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import { CurrentUserAvatar } from '../../../components/ProfileAvatar'
import './mismatch_checks.css'

type QueueItem = {
  id: number
  document_id?: number
  comparison_document_id?: number | null
  label: string
  flag: string
  context: string
  amount: string
  active: boolean
  status?: string
  expected_amount_text?: string | null
  variance_text?: string | null
  confidence?: number | null
}

type FieldRecord = {
  field_name: string
  extracted_value: string
  corrected_value?: string | null
  confidence?: number | null
}

type MismatchDetail = {
  mismatch: QueueItem & {
    filename?: string
    notes?: string | null
  }
  document_fields: FieldRecord[]
  comparison_document?: {
    id: number
    filename: string
    folder?: string | null
  } | null
  comparison_fields: FieldRecord[]
}

const recentResolutions = [
  {
    title: 'INV-2024-081 Fixed',
    note: 'Manual adjustment by Sarah J.',
    tone: 'primary',
  },
  {
    title: 'INV-2024-079 Ignored',
    note: 'Flagged as recurring variance.',
    tone: 'muted',
  },
]

function MismatchChecks() {
  const QUEUE_ENDPOINT = 'http://localhost:8000/mismatch-checks/queue'
  const DETAIL_ENDPOINT = 'http://localhost:8000/mismatch-checks'
  const PREVIEW_ENDPOINT = 'http://localhost:8000/preview'
  const OCR_FROM_UPLOAD_ENDPOINT = 'http://localhost:8000/ocr-from-upload'
  const [activeQueue, setActiveQueue] = useState<QueueItem[]>([])
  const [queueStatus, setQueueStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [selectedMismatchId, setSelectedMismatchId] = useState<number | null>(null)
  const [detailStatus, setDetailStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  )
  const [detail, setDetail] = useState<MismatchDetail | null>(null)
  const [actionStatus, setActionStatus] = useState<'idle' | 'saving'>('idle')
  const [displayAmountOverride, setDisplayAmountOverride] = useState<string | null>(null)

  const visibleQueue = activeQueue.filter((item) => item.active)
  const flaggedCount = visibleQueue.length
  const pendingCount = visibleQueue.filter((item) => item.status === 'PENDING').length

  const getFieldValue = (fields: FieldRecord[], name: string) => {
    const field = fields.find((item) => item.field_name === name)
    return field?.corrected_value || field?.extracted_value || 'Not found'
  }

  const digitsOnly = (value: string) => value.replace(/\D/g, '')

  const parseNumericAmount = (value: string) => {
    const cleaned = value
      .replace(/[^0-9.]/g, '')
      .replace(/(?<=\d)O(?=\d)/g, '0')
      .trim()

    if (!/^\d+(?:\.\d+)?$/.test(cleaned)) {
      return null
    }

    const parsed = Number(cleaned)
    return Number.isFinite(parsed) ? parsed : null
  }

  const getSafeMismatchAmount = (
    fields: FieldRecord[],
    mismatchAmount?: string,
    overrideAmount?: string | null
  ) => {
    if (overrideAmount && overrideAmount !== 'Not found') {
      return overrideAmount
    }

    const documentAmount = getFieldValue(fields, 'Amount')
    const reference = getFieldValue(fields, 'Reference')
    const documentAmountDigits = digitsOnly(documentAmount)
    const referenceDigits = digitsOnly(reference)
    const mismatchDigits = digitsOnly(mismatchAmount || '')

    if (
      documentAmount &&
      documentAmount !== 'Not found' &&
      documentAmountDigits &&
      documentAmountDigits !== referenceDigits
    ) {
      return documentAmount
    }

    if (
      mismatchAmount &&
      mismatchAmount !== 'Not found' &&
      mismatchDigits &&
      mismatchDigits !== referenceDigits
    ) {
      return mismatchAmount
    }

    if (
      referenceDigits &&
      documentAmountDigits === referenceDigits &&
      mismatchDigits === referenceDigits
    ) {
      return 'Actual amount unavailable'
    }

    return documentAmount || mismatchAmount || 'Not found'
  }

  const extractSafeVoucherAmount = (text: string) => {
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)

    const cleanAmountToken = (rawValue: string) => {
      let cleaned = rawValue
        .replace(/₱|PHP|Php|php|P/g, '')
        .replace(/,/g, '')
        .replace(/\s/g, '')
        .trim()
      cleaned = cleaned.replace(/(?<=\d)O(?=\d)/g, '0')
      if ((cleaned.match(/\./g) || []).length > 1) {
        const lastDot = cleaned.lastIndexOf('.')
        cleaned = cleaned.slice(0, lastDot).replace(/\./g, '') + cleaned.slice(lastDot)
      }
      return cleaned
    }

    const extractAmounts = (sourceLine: string) =>
      (sourceLine.match(/(PHP|Php|php|₱|P)?\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?/g) ?? [])
        .map((value) => cleanAmountToken(value))
        .filter(
          (value) => value.length > 0 && /^\d+(?:\.\d+)?$/.test(value) && Number(value) >= 1000
        )

    const priorityLines = lines.flatMap((line, index) => {
      const upper = line.toUpperCase()
      if (
        !upper.includes('CHEQUE AMOUNT') &&
        !upper.includes('AMOUNT') &&
        !upper.includes('TOTAL')
      ) {
        return []
      }
      return [line, lines[index + 1] ?? '', lines[index + 2] ?? '']
    })

    const candidates = priorityLines.flatMap((line) => extractAmounts(line))
    if (candidates.length === 0) return null

    return candidates.sort((a, b) => Number(b) - Number(a))[0] ?? null
  }

  const extractBetterVoucherAmount = (text: string) => {
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)

    const isReferenceLine = (sourceLine: string) => {
      const upper = sourceLine.toUpperCase()
      return (
        upper.includes('CV NUMBER') ||
        upper.includes('CV NO') ||
        upper.includes('APV') ||
        upper.includes('REFERENCE') ||
        upper.includes('REF NO')
      )
    }

    const cleanAmountToken = (rawValue: string) => {
      let cleaned = rawValue.replace(/[^0-9.O]/g, '').trim()
      cleaned = cleaned.replace(/(?<=\d)O(?=\d)/g, '0')
      if ((cleaned.match(/\./g) || []).length > 1) {
        const lastDot = cleaned.lastIndexOf('.')
        cleaned = cleaned.slice(0, lastDot).replace(/\./g, '') + cleaned.slice(lastDot)
      }
      return cleaned
    }

    const extractAmounts = (sourceLine: string) =>
      (
        sourceLine.match(
          /(?:PHP|Php|php|â‚±)?\s?(?:\d{1,3}(?:,\d{3})+|\d{4,})(?:\.\d{2})?/g
        ) ?? []
      )
        .map((value) => cleanAmountToken(value))
        .filter(
          (value) =>
            value.length > 0 &&
            /^\d+(?:\.\d+)?$/.test(value) &&
            Number(value) >= 1000
        )

    const priorityLines = lines.flatMap((line, index) => {
      const upper = line.toUpperCase()
      if (
        !upper.includes('CHEQUE AMOUNT') &&
        !upper.includes('AMOUNT') &&
        !upper.includes('TOTAL')
      ) {
        return []
      }

      return [line, lines[index + 1] ?? '', lines[index + 2] ?? '']
    })

    const candidates = priorityLines
      .filter((line) => line && !isReferenceLine(line))
      .flatMap((line) => extractAmounts(line))

    if (candidates.length === 0) {
      return null
    }

    return (
      candidates.sort((left, right) => {
        const leftValue = parseNumericAmount(left) ?? 0
        const rightValue = parseNumericAmount(right) ?? 0
        const leftHasDecimals = left.includes('.') ? 1 : 0
        const rightHasDecimals = right.includes('.') ? 1 : 0

        if (rightHasDecimals !== leftHasDecimals) {
          return rightHasDecimals - leftHasDecimals
        }

        return rightValue - leftValue
      })[0] ?? null
    )
  }

  const loadQueue = async () => {
    try {
      const response = await fetch(QUEUE_ENDPOINT)
      if (!response.ok) {
        throw new Error('Failed to load mismatch queue')
      }
      const data = await response.json()
      const queue = data.queue || []
      setActiveQueue(queue)
      setSelectedMismatchId((current) => {
        const nextActiveQueue = queue.filter((item: QueueItem) => item.active)
        if (current && nextActiveQueue.some((item: QueueItem) => item.id === current)) {
          return current
        }
        return nextActiveQueue[0]?.id ?? queue[0]?.id ?? null
      })
      setQueueStatus('ready')
    } catch {
      setQueueStatus('error')
    }
  }

  useEffect(() => {
    loadQueue()
  }, [])

  useEffect(() => {
    if (!selectedMismatchId) return

    const loadDetail = async () => {
      try {
        setDetailStatus('loading')
        const response = await fetch(`${DETAIL_ENDPOINT}/${selectedMismatchId}`)
        if (!response.ok) {
          throw new Error('Failed to load mismatch detail')
        }
        const data = await response.json()
        setDetail(data)
        setDetailStatus('ready')
      } catch {
        setDetailStatus('error')
      }
    }

    loadDetail()
  }, [selectedMismatchId])

  useEffect(() => {
    if (!detail?.mismatch.document_id) {
      setDisplayAmountOverride(null)
      return
    }

    const currentAmount = getFieldValue(detail.document_fields, 'Amount')
    const currentReference = getFieldValue(detail.document_fields, 'Reference')
    const currentAmountDigits = digitsOnly(currentAmount)
    const currentReferenceDigits = digitsOnly(currentReference)

    if (
      !currentAmountDigits ||
      !currentReferenceDigits ||
      currentAmountDigits !== currentReferenceDigits
    ) {
      setDisplayAmountOverride(null)
      return
    }

    const loadSaferAmount = async () => {
      try {
        const response = await fetch(OCR_FROM_UPLOAD_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: detail.mismatch.document_id }),
        })
        if (!response.ok) {
          setDisplayAmountOverride(null)
          return
        }
        const data = await response.json()
        const saferAmount =
          extractBetterVoucherAmount(data.text || '') ||
          extractSafeVoucherAmount(data.text || '')
        if (saferAmount && digitsOnly(saferAmount) !== currentReferenceDigits) {
          setDisplayAmountOverride(saferAmount)
          return
        }
        setDisplayAmountOverride(null)
      } catch {
        setDisplayAmountOverride(null)
      }
    }

    loadSaferAmount()
  }, [detail])

  const updateMismatchStatus = async (status: 'RESOLVED' | 'IGNORED') => {
    if (!selectedMismatchId) return
    try {
      setActionStatus('saving')
      const response = await fetch(`${DETAIL_ENDPOINT}/${selectedMismatchId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          notes:
            status === 'RESOLVED'
              ? 'Resolved from the mismatch workspace.'
              : 'Ignored from the mismatch workspace.',
        }),
      })
      if (!response.ok) {
        throw new Error('Failed to update mismatch status')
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

  return (
    <main className="mismatch-checks">
      <header className="mismatch-topbar">
        <div className="mismatch-brand">
          <div className="mismatch-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="mismatch-brand-text">
            <span className="mismatch-brand-title">AI²</span>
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
            <span className="mismatch-eyebrow">
              Workflow and Exception Detection
            </span>
            <h1>Mismatch Checks</h1>
          </div>
          <div className="mismatch-status-panel">
            <span className="mismatch-status-label">Live Status Summary</span>
            <div className="mismatch-status-pills">
              <span className="mismatch-pill danger">{flaggedCount} Flagged</span>
              <span className="mismatch-pill neutral">{pendingCount} Pending</span>
            </div>
          </div>
        </header>

        <div className="mismatch-grid">
          <section className="mismatch-column mismatch-left">
            <div className="mismatch-card">
              <div className="mismatch-card-header">
                <h3>Active Queue</h3>
                <button type="button" className="mismatch-icon-button soft" aria-label="Filter list">
                  <span className="material-symbols-outlined">filter_list</span>
                </button>
              </div>
              <div className="mismatch-queue">
                {queueStatus === 'loading' && (
                  <div className="queue-empty-state">Loading documents from database...</div>
                )}
                {queueStatus === 'error' && (
                  <div className="queue-empty-state">
                    Unable to load queue data from the backend.
                  </div>
                )}
                {queueStatus === 'ready' && visibleQueue.length === 0 && (
                  <div className="queue-empty-state">
                    No active mismatch records found right now.
                  </div>
                )}
                {visibleQueue.map((item) => (
                  <article
                    key={`${item.id}-${item.label}`}
                    className={`queue-item ${item.active ? 'is-alert' : 'is-muted'} ${
                      selectedMismatchId === item.id ? 'is-selected' : ''
                    }`}
                    onClick={() => setSelectedMismatchId(item.id)}
                  >
                    {item.active && <span className="queue-accent" aria-hidden="true" />}
                    <div className="queue-item-header">
                      <span className="queue-id">{item.label}</span>
                      <span className={`queue-badge ${item.active ? 'alert' : 'muted'}`}>
                        {item.flag}
                      </span>
                    </div>
                    <p className="queue-context">{item.context}</p>
                    <div className="queue-item-footer">
                      <strong>{item.amount}</strong>
                      {item.active && (
                        <span className="material-symbols-outlined queue-arrow">
                          arrow_forward_ios
                        </span>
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
                  <p>Smart Analysis</p>
                </div>
              </div>
              <p className="mismatch-ai-copy">
                Systematic <strong>2.5% discrepancy</strong> detected in tax
                calculations across the last 4 invoices from{' '}
                <strong>Global Link Tech</strong>.
              </p>
              <div className="mismatch-ai-progress" aria-hidden="true">
                <span />
              </div>
              <button type="button" className="mismatch-ai-button">
                Analyze Vendor Pattern
              </button>
            </div>
          </section>

          <section className="mismatch-column mismatch-main">
            <div className="workspace-card">
              <div className="workspace-header">
                <div>
                  <h2>Comparison Workspace</h2>
                  <div className="workspace-substatus">
                    <span className="status-dot" aria-hidden="true" />
                    <p>
                      {detail?.mismatch.label
                        ? `Stored mismatch loaded for ${detail.mismatch.label}`
                        : 'Select a mismatch from the queue'}
                    </p>
                  </div>
                </div>
                <div className="workspace-actions">
                  <button
                    type="button"
                    className="workspace-button ghost"
                    disabled={!detail || actionStatus === 'saving'}
                    onClick={() => updateMismatchStatus('IGNORED')}
                  >
                    Ignore Flag
                  </button>
                  <button
                    type="button"
                    className="workspace-button solid"
                    disabled={!detail || actionStatus === 'saving'}
                    onClick={() => updateMismatchStatus('RESOLVED')}
                  >
                    Resolve Mismatch
                  </button>
                </div>
              </div>

              {detailStatus === 'loading' && (
                <div className="workspace-empty-state">
                  Loading mismatch record from database...
                </div>
              )}
              {detailStatus === 'error' && (
                <div className="workspace-empty-state">
                  Unable to load the selected mismatch record.
                </div>
              )}
              {detailStatus === 'ready' && detail && (
                <>
                  <div className="workspace-columns">
                    <section className="doc-panel">
                      <div className="doc-panel-banner dark">
                        <span>Stored Document</span>
                        <span className="material-symbols-outlined">description</span>
                      </div>
                      <div className="doc-panel-body">
                        <div className="field-list">
                          <div className="field-row">
                            <span>Vendor</span>
                            <strong>{getFieldValue(detail.document_fields, 'Vendor')}</strong>
                          </div>
                          <div className="field-row">
                            <span>Date</span>
                            <strong>
                              {getFieldValue(detail.document_fields, 'Document Date')}
                            </strong>
                          </div>
                          <div className="field-row highlight error">
                            <span>Total Amount</span>
                            <strong>
                              {getSafeMismatchAmount(
                                detail.document_fields,
                                detail.mismatch.amount,
                                displayAmountOverride
                              )}
                            </strong>
                          </div>
                          <div className="field-row">
                            <span>Reference</span>
                            <strong>{getFieldValue(detail.document_fields, 'Reference')}</strong>
                          </div>
                        </div>
                        <div className="doc-image-frame">
                          {detail.mismatch.document_id ? (
                            <img
                              src={`${PREVIEW_ENDPOINT}/${detail.mismatch.document_id}`}
                              alt={detail.mismatch.filename || detail.mismatch.label}
                            />
                          ) : (
                            <div className="doc-image-placeholder">Preview unavailable</div>
                          )}
                        </div>
                      </div>
                    </section>

                    <section className="doc-panel">
                      <div className="doc-panel-banner violet">
                        <span>
                          {detail.comparison_document ? 'Comparison Document' : 'Mismatch Record'}
                        </span>
                        <span className="material-symbols-outlined">database</span>
                      </div>
                      <div className="doc-panel-body violet-tint">
                        <div className="field-list">
                          <div className="field-row">
                            <span>Status</span>
                            <strong>{detail.mismatch.status || 'OPEN'}</strong>
                          </div>
                          <div className="field-row">
                            <span>Context</span>
                            <strong>{detail.mismatch.context}</strong>
                          </div>
                          <div className="field-row highlight primary">
                            <span>Expected Total</span>
                            <strong>
                              {detail.mismatch.expected_amount_text || 'Not set'}
                            </strong>
                          </div>
                          <div className="field-row">
                            <span>
                              {detail.comparison_document ? 'Matched Document' : 'Variance'}
                            </span>
                            <strong>
                              {detail.comparison_document
                                ? detail.comparison_document.filename
                                : detail.mismatch.variance_text || 'Not set'}
                            </strong>
                          </div>
                        </div>
                        {detail.comparison_document ? (
                          <div className="variance-card">
                            <div className="variance-card-header">
                              <span className="material-symbols-outlined">compare_arrows</span>
                              <h4>Comparison Fields</h4>
                            </div>
                            <div className="comparison-field-list">
                              <div className="comparison-field-row">
                                <span>Vendor</span>
                                <strong>
                                  {getFieldValue(detail.comparison_fields, 'Vendor')}
                                </strong>
                              </div>
                              <div className="comparison-field-row">
                                <span>Date</span>
                                <strong>
                                  {getFieldValue(
                                    detail.comparison_fields,
                                    'Document Date'
                                  )}
                                </strong>
                              </div>
                              <div className="comparison-field-row">
                                <span>Amount</span>
                                <strong>
                                  {getFieldValue(detail.comparison_fields, 'Amount')}
                                </strong>
                              </div>
                              <div className="comparison-field-row">
                                <span>Reference</span>
                                <strong>
                                  {getFieldValue(detail.comparison_fields, 'Reference')}
                                </strong>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="variance-card">
                            <div className="variance-card-header">
                              <span className="material-symbols-outlined">warning</span>
                              <h4>Stored Notes</h4>
                            </div>
                            <p>{detail.mismatch.notes || 'No notes saved for this mismatch.'}</p>
                          </div>
                        )}
                      </div>
                    </section>
                  </div>

                  <footer className="workspace-footer">
                    <div className="workspace-metrics">
                      <div className="workspace-metric error">
                        <span className="metric-dot" aria-hidden="true" />
                        <strong>
                          Variance: {detail.mismatch.variance_text || 'Not set'}
                        </strong>
                      </div>
                      <div className="workspace-metric primary">
                        <span className="metric-dot" aria-hidden="true" />
                        <strong>
                          Confidence:{' '}
                          {detail.mismatch.confidence != null
                            ? `${Math.round(detail.mismatch.confidence * 100)}%`
                            : 'N/A'}
                        </strong>
                      </div>
                    </div>
                    <div className="workspace-history">
                      <span className="material-symbols-outlined">history</span>
                      <span>{detail.mismatch.status || 'OPEN'} mismatch record</span>
                    </div>
                  </footer>
                </>
              )}
            </div>
          </section>
        </div>

        <section className="mismatch-bottom-grid">
          <div className="mismatch-card compact">
            <h4>Recent Resolutions</h4>
            <div className="resolution-list">
              {recentResolutions.map((item) => (
                <div key={item.title} className="resolution-item">
                  <span className={`resolution-dot ${item.tone}`} aria-hidden="true" />
                  <div>
                    <p>{item.title}</p>
                    <span>{item.note}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mismatch-card optimization-card">
            <div className="optimization-copy">
              <div className="optimization-label">
                <span className="material-symbols-outlined">settings_suggest</span>
                <h4>Ruleset Optimization</h4>
              </div>
              <p>
                Currently suppressing mismatches under <strong>$5.00</strong>{' '}
                for verified vendors. Would you like to increase this threshold
                to <strong>$10.00</strong> based on last month&apos;s low-risk
                patterns?
              </p>
            </div>
            <div className="optimization-actions">
              <button type="button" className="workspace-button ghost">
                Decline
              </button>
              <button type="button" className="workspace-button dark">
                Apply Optimization
              </button>
            </div>
          </div>
        </section>
      </section>
    </main>
  )
}

export default MismatchChecks
