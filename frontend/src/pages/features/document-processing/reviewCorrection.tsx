import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import './reviewCorrection.css'

type UploadRecord = {
  id: number
  filename: string
  folder?: string
}

type FieldRow = {
  field_name: string
  extracted_value: string
  corrected_value: string
  confidence?: number
}

function ReviewCorrection() {
  const UPLOADS_ENDPOINT = 'http://localhost:8000/uploads'
  const FIELDS_ENDPOINT = 'http://localhost:8000/fields'
  const EXTRACT_ENDPOINT = 'http://localhost:8000/extract-fields'

  const [uploads, setUploads] = useState<UploadRecord[]>([])
  const [active, setActive] = useState<UploadRecord | null>(null)
  const [fields, setFields] = useState<FieldRow[]>([])
  const [status, setStatus] = useState('')
  const [folderFilter, setFolderFilter] = useState('Disbursement Voucher')
  const [showFolder, setShowFolder] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [modalSelection, setModalSelection] = useState(0)
  const [isMaximized, setIsMaximized] = useState(false)

  const loadUploads = async () => {
    const response = await fetch(UPLOADS_ENDPOINT)
    if (!response.ok) return
    const data = await response.json()
    setUploads(data.uploads || [])
  }

  const filteredUploads = uploads.filter(
    (item) => (item.folder || 'Other Documents') === folderFilter
  )

  const loadFields = async (doc: UploadRecord | null) => {
    if (!doc) return
    let data: any = null
    try {
      const response = await fetch(`${FIELDS_ENDPOINT}/${doc.id}`)
      if (response.ok) {
        data = await response.json()
      }
    } catch {
      data = null
    }
    if (data?.fields && data.fields.length > 0) {
      setFields(
        data.fields.map((field: any) => ({
          field_name: field.field_name,
          extracted_value: field.extracted_value || '',
          corrected_value: field.corrected_value || field.extracted_value || '',
          confidence: field.confidence,
        }))
      )
      return
    }
    const build = await fetch(EXTRACT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: doc.id }),
    })
    if (!build.ok) return
    const buildData = await build.json()
    if (buildData.fields && buildData.fields.length > 0) {
      setFields(
        buildData.fields.map((field: any) => ({
          field_name: field.field_name,
          extracted_value: field.extracted_value || '',
          corrected_value: field.extracted_value || '',
          confidence: field.confidence,
        }))
      )
    }
  }

  useEffect(() => {
    loadUploads()
  }, [])

  useEffect(() => {
    loadFields(active)
  }, [active])

  const saveCorrections = async () => {
    if (!active) return
    setStatus('Saving...')
    await fetch(`${FIELDS_ENDPOINT}/${active.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: fields.map((field) => ({
          field_name: field.field_name,
          corrected_value: field.corrected_value,
        })),
      }),
    })
    setStatus('Saved')
    await loadFields(active)
  }

  return (
    <main className="review">
      <header className="review-topbar">
        <div className="review-brand">
          <div className="review-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="review-brand-text">
            <span className="review-brand-title">AI²</span>
            <span className="review-brand-subtitle">AI-Assisted Financial System</span>
          </div>
        </div>
        <nav className="review-nav" aria-label="Primary">
          <Link to="/home">Home</Link>
          <Link to="/about">About</Link>
          <a href="#">Solutions</a>
        </nav>
        <div className="review-actions">
          <button className="review-save" type="button" onClick={saveCorrections}>
            Save Corrections
          </button>
        </div>
      </header>

      <section className="review-layout">
        <aside className="review-sidebar">
          <h3>Documents</h3>
          <div className="review-folder-grid">
            {['Disbursement Voucher', 'Payment Voucher'].map((label) => (
              <button
                key={label}
                type="button"
                className={`review-folder-card ${folderFilter === label ? 'active' : ''}`}
                onClick={() => {
                  setFolderFilter(label)
                  setShowFolder(true)
                  setModalSelection(0)
                }}
              >
                <span className="review-folder-icon" aria-hidden="true"></span>
                <span className="review-folder-label">{label}</span>
              </button>
            ))}
          </div>
          <div className="review-list">
            {active ? (
              <button type="button" className="active">
                <span>{active.filename}</span>
                <em>{active.folder || 'Other Documents'}</em>
              </button>
            ) : (
              <div className="review-empty">No document selected.</div>
            )}
          </div>
        </aside>
        <div className="review-panel">
          <div className="review-header">
            <div>
              <p>Review & Correction</p>
              <h2>{active ? active.filename : 'No document selected'}</h2>
            </div>
            <span className="review-status">{status}</span>
          </div>
          <div className="review-fields">
            {fields.length === 0 ? (
              <div className="review-empty">No fields extracted yet.</div>
            ) : (
              fields.map((field) => (
                <div key={field.field_name} className="review-card">
                  <div className="review-card-header">
                    <h4>{field.field_name}</h4>
                    <div className="review-card-meta">
                      {field.confidence ? (
                        <span>{`${(field.confidence * 100).toFixed(1)}%`}</span>
                      ) : null}
                      {field.corrected_value !== field.extracted_value ? (
                        <span className="review-corrected">Corrected</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="review-values">
                    <label>Extracted</label>
                    <input value={field.extracted_value} readOnly />
                    <label>Corrected</label>
                    <input
                      value={field.corrected_value}
                      onChange={(event) =>
                        setFields((prev) =>
                          prev.map((item) =>
                            item.field_name === field.field_name
                              ? { ...item, corrected_value: event.target.value }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
      {showFolder ? (
        <div className="folder-modal" role="dialog" aria-modal="true">
          <div className={`folder-modal-card ${isMaximized ? 'maximized' : ''}`}>
            <div className="folder-header">
              <div>
                <p>Folder</p>
                <h4>{folderFilter}</h4>
              </div>
              <div className="window-actions" aria-label="Window controls">
                <button
                  type="button"
                  aria-label={isMaximized ? 'Restore' : 'Maximize'}
                  onClick={() => setIsMaximized((prev) => !prev)}
                >
                  <span className="material-symbols-outlined">
                    {isMaximized ? 'filter_none' : 'crop_square'}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => {
                    setShowFolder(false)
                    setIsMaximized(false)
                  }}
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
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
              {filteredUploads.filter((item) =>
                item.filename.toLowerCase().includes(searchTerm.trim().toLowerCase())
              ).length === 0 ? (
                <div className="empty-files">No files in this folder.</div>
              ) : (
                filteredUploads
                  .filter((item) =>
                    item.filename.toLowerCase().includes(searchTerm.trim().toLowerCase())
                  )
                  .map((item, index) => (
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
                  const visible = filteredUploads.filter((item) =>
                    item.filename.toLowerCase().includes(searchTerm.trim().toLowerCase())
                  )
                  if (visible.length === 0) return
                  const selected = visible[modalSelection]
                  setActive(selected || null)
                  setShowFolder(false)
                  setIsMaximized(false)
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

export default ReviewCorrection

