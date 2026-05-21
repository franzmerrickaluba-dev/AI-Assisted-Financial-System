import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import { CurrentUserAvatar } from '../../../components/ProfileAvatar'
import './fieldExtractionEngine.css'

type UploadRecord = {
  id: number
  filename: string
  size?: number
  folder?: string
  created_at?: string
}

type FieldSummaryRow = {
  id: number
  filename: string
  folder?: string
  created_at?: string
  document_type?: string
  vendor?: string
  document_date?: string
  amount?: string
  reference?: string
}

function FieldExtractionEngine() {
  const OCR_ENDPOINT = 'http://localhost:8000/ocr-from-upload'
  const EXTRACT_ENDPOINT = 'http://localhost:8000/extract-fields'
  const UPLOADS_ENDPOINT = 'http://localhost:8000/uploads'
  const FIELD_SUMMARY_ENDPOINT = 'http://localhost:8000/fields-summary'

  const [uploads, setUploads] = useState<UploadRecord[]>([])
  const [fieldSummaries, setFieldSummaries] = useState<FieldSummaryRow[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [progressValue, setProgressValue] = useState(0)
  const [isExtracting, setIsExtracting] = useState(false)
  const [isComplete, setIsComplete] = useState(false)
  const [fields, setFields] = useState<{ label: string; value: string }[]>([])
  const [folderFilter, setFolderFilter] = useState('Disbursement Voucher')
  const [searchTerm, setSearchTerm] = useState('')
  const [showFolder, setShowFolder] = useState(false)
  const [modalSelection, setModalSelection] = useState(0)
  const [isMaximized, setIsMaximized] = useState(false)

  const loadUploads = async () => {
    try {
      const response = await fetch(UPLOADS_ENDPOINT)
      if (!response.ok) return
      const data = await response.json()
      setUploads(data.uploads || [])
    } catch {
      // Ignore in demo mode.
    }
  }

  const loadFieldSummaries = async () => {
    try {
      const response = await fetch(FIELD_SUMMARY_ENDPOINT)
      if (!response.ok) return
      const data = await response.json()
      setFieldSummaries(data.rows || [])
    } catch {
      // Ignore in demo mode.
    }
  }

  useEffect(() => {
    loadUploads()
    loadFieldSummaries()
  }, [])

  useEffect(() => {
    if (showFolder) {
      loadUploads()
    }
  }, [showFolder])

  const filteredUploads = uploads.filter((item) => {
    const matchesFolder = (item.folder || 'Other Documents') === folderFilter
    const matchesSearch =
      searchTerm.trim().length === 0 ||
      item.filename.toLowerCase().includes(searchTerm.trim().toLowerCase())
    return matchesFolder && matchesSearch
  })

  useEffect(() => {
    if (selectedIndex >= filteredUploads.length) {
      setSelectedIndex(0)
    }
  }, [filteredUploads.length, selectedIndex])

  const active = filteredUploads[selectedIndex]
  const filteredSummaryRows = fieldSummaries.filter((row) => {
    const matchesFolder = (row.folder || 'Other Documents') === folderFilter
    const matchesSearch =
      searchTerm.trim().length === 0 ||
      row.filename.toLowerCase().includes(searchTerm.trim().toLowerCase())
    return matchesFolder && matchesSearch
  })
  const sizeMb = Math.max(
    0.3,
    ((active as UploadRecord | undefined)?.size ?? 0.3 * 1024 * 1024) /
      (1024 * 1024)
  )

  const mapBackendFields = (backendFields: any[]) => {
    const byName: Record<string, string> = {}
    ;(backendFields || []).forEach((field) => {
      byName[field.field_name] = field.extracted_value || ''
    })
    return [
      { label: 'Document Type', value: byName['Document Type'] || 'Unclassified' },
      { label: 'Vendor', value: byName['Vendor'] || 'Unknown' },
      { label: 'Document Date', value: byName['Document Date'] || 'Not found' },
      { label: 'Amount', value: byName['Amount'] || 'Not found' },
      { label: 'Reference', value: byName['Reference'] || 'Not found' },
    ]
  }

  const statusTitle =
    !isExtracting && !isComplete
      ? 'No Extraction in Progress'
      : isComplete
        ? 'Extraction Complete'
        : 'Precision Extraction in Progress'
  const statusBody =
    !isExtracting && !isComplete
      ? 'Choose a file, then click Extract File to begin.'
      : isComplete
        ? 'All fields have been verified and are ready for review.'
        : 'Our atelier is meticulously identifying fields and verifying cryptographic signatures.'

  const handleExtract = async () => {
    if (isExtracting || filteredUploads.length === 0 || !active) return
    setIsExtracting(true)
    setIsComplete(false)
    setProgressValue(0)
    setFields([])

    const duration = Math.min(12000, 3000 + sizeMb * 2000)
    const progressPromise = new Promise<void>((resolve) => {
      const start = Date.now()
      const timer = window.setInterval(() => {
        const elapsed = Date.now() - start
        const next = Math.min(100, Math.round((elapsed / duration) * 100))
        setProgressValue(next)
        if (next >= 100) {
          window.clearInterval(timer)
          resolve()
        }
      }, 120)
    })

    const ocrPromise = (async () => {
      const response = await fetch(OCR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: active.id }),
      })
      if (!response.ok) {
        throw new Error('OCR failed')
      }
      return true
    })()

    const extractPromise = (async () => {
      const response = await fetch(EXTRACT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: active.id }),
      })
      if (!response.ok) {
        throw new Error('Extraction failed')
      }
      const data = await response.json()
      return data.fields || []
    })()

    try {
      const [, backendFields] = await Promise.all([ocrPromise, extractPromise, progressPromise])
      setFields(mapBackendFields(backendFields))
      loadFieldSummaries()
      setIsComplete(true)
    } catch {
      setFields([{ label: 'Status', value: 'OCR failed. Re-upload the file.' }])
    } finally {
      setIsExtracting(false)
    }
  }

  return (
    <main className="extract">
      <header className="extract-topbar">
        <div className="extract-brand">
          <div className="extract-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="extract-brand-text">
            <span className="extract-brand-title">AI²</span>
            <span className="extract-brand-subtitle">AI-Assisted Financial System</span>
          </div>
        </div>
        <nav className="extract-nav" aria-label="Primary">
          <Link to="/home">Home</Link>
          <Link to="/about">About</Link>
              <a href="#">Docs</a>
        </nav>
          <div className="extract-actions">
            <button className="extract-profile" type="button" aria-label="Profile">
              <CurrentUserAvatar className="extract-profile-avatar" ariaLabel="Current user profile" />
            </button>
        </div>
      </header>

      <section className="extract-shell">
        <div className="extract-card">
          <div className="extract-icon">
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <rect x="22" y="16" width="20" height="28" rx="3" />
              <path d="M26 24h12" />
              <path d="M26 30h12" />
            </svg>
          </div>
          <h2>{statusTitle}</h2>
          <p>{statusBody}</p>
          <div className="extract-progress">
            <span style={{ width: progressValue + '%' }}></span>
          </div>
          <div className="extract-progress-label">
            {isComplete
              ? '100% COMPLETE'
              : !isExtracting
                ? 'NOT STARTED'
                : `${progressValue}% ANALYZED`}
          </div>
        </div>

        <section className="extract-panel">
          <div className="panel-header">
            <h3>Choose File</h3>
            <div className="selected-file">
              {active ? `Selected: ${active.filename}` : 'No file selected'}
            </div>
            <button
              className="extract-action"
              type="button"
              onClick={handleExtract}
              disabled={isExtracting || filteredUploads.length === 0}
            >
              {isComplete ? 'Extract Again' : 'Extract File'}
            </button>
          </div>
          <div className="panel-controls"></div>
          <div className="folder-grid">
            {['Disbursement Voucher', 'Payment Voucher'].map((label) => (
              <div key={label} className="folder-card">
                <button
                  type="button"
                  className="folder-icon-btn"
                  onClick={() => {
                    setFolderFilter(label)
                    setShowFolder(true)
                  }}
                  aria-label={`Open ${label}`}
                >
                  <span className="folder-icon" aria-hidden="true"></span>
                </button>
                <p>{label}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="extract-panel">
          <div className="panel-title">
            <span className="pill">Primary</span>
            <h3>Extracted Fields by File</h3>
          </div>
          <div className="fields-summary-shell">
            {filteredSummaryRows.length === 0 ? (
              <div className="empty-fields">No extracted field summaries yet.</div>
            ) : (
              <div className="fields-summary-table">
                <div className="fields-summary-row fields-summary-head">
                  <span>File</span>
                  <span>Document Type</span>
                  <span>Vendor</span>
                  <span>Date</span>
                  <span>Amount</span>
                  <span>Reference</span>
                </div>
                {filteredSummaryRows.map((row) => (
                  <div
                    key={row.id}
                    className={`fields-summary-row ${
                      row.id === active?.id ? 'active' : ''
                    }`}
                  >
                    <span title={row.filename}>{row.filename}</span>
                    <span>{row.document_type || 'Unclassified'}</span>
                    <span>{row.vendor || 'Unknown'}</span>
                    <span>{row.document_date || 'Not found'}</span>
                    <span>{row.amount || 'Not found'}</span>
                    <span>{row.reference || 'Not found'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="fields-grid">
            {fields.length === 0 ? (
              <div className="empty-fields">
                Choose and extract a file to preview its field details.
              </div>
            ) : (
              fields.map((field) => (
                <div key={field.label}>
                  <label>{field.label}</label>
                  <p>{field.value}</p>
                </div>
              ))
            )}
          </div>
          <button className="review-btn" type="button">
            Review Full Extraction
          </button>
        </section>
      </section>

      {showFolder ? (
        <div className="folder-modal" role="dialog" aria-modal="true">
          <div className={`folder-modal-card ${isMaximized ? 'maximized' : ''}`}>
            <div className="folder-header">
              <div>
                <p>Folder</p>
                <h4>{folderFilter === 'All' ? 'All Documents' : folderFilter}</h4>
              </div>
              <div className="window-actions" aria-label="Window controls">
                <button
                  type="button"
                  aria-label={isMaximized ? 'Restore' : 'Maximize'}
                  onClick={() => setIsMaximized((prev) => !prev)}
                >
                  ?
                </button>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => {
                    setShowFolder(false)
                    setIsMaximized(false)
                  }}
                >
                  ×
                </button>
              </div>
            </div>
            <div className="folder-tabs">
              {['Disbursement Voucher', 'Payment Voucher'].map((label) => (
                <button
                  key={label}
                  type="button"
                  className={`folder-pill ${folderFilter === label ? 'active' : ''}`}
                  onClick={() => setFolderFilter(label)}
                >
                  <span className="folder-icon" aria-hidden="true"></span>
                  {label}
                </button>
              ))}
            </div>
            <div className="folder-search">
              <label>
                Search
                <input
                  placeholder="Search file name"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </label>
            </div>
            <div className="folder-list">
              {filteredUploads.length === 0 ? (
                <div className="empty-files">No files in this folder.</div>
              ) : (
                filteredUploads.map((item, index) => (
                  <button
                    key={item.id}
                    className={`folder-item ${index === modalSelection ? 'active' : ''}`}
                    type="button"
                    onClick={() => setModalSelection(index)}
                  >
                    <span>{item.filename}</span>
                    <em>{item.folder || 'Other Documents'}</em>
                  </button>
                ))
              )}
            </div>
            <div className="folder-actions">
              <button
                type="button"
                className="review-btn"
                onClick={() => {
                  if (filteredUploads.length === 0) return
                  const selected = filteredUploads[modalSelection]
                  const newIndex = filteredUploads.findIndex((item) => item.id === selected.id)
                  if (newIndex >= 0) {
                    setSelectedIndex(newIndex)
                  }
                  setIsComplete(false)
                  setIsExtracting(false)
                  setProgressValue(0)
                  setFields([])
                  setShowFolder(false)
                }}
              >
                Choose File
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  )
}

export default FieldExtractionEngine
