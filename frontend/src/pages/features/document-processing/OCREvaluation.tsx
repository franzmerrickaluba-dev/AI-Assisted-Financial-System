import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import './OCREvaluation.css'

type UploadRecord = {
  id: number
  filename: string
  folder?: string
}

type FieldItem = {
  name: string
  value: string
  confidence: number
}

function OCREvaluation() {
  const UPLOADS_ENDPOINT = 'http://localhost:8000/uploads'
  const OCR_ENDPOINT = 'http://localhost:8000/ocr-from-upload'
  const EXTRACT_ENDPOINT = 'http://localhost:8000/extract-fields'
  const FIELDS_ENDPOINT = 'http://localhost:8000/fields'
  const PREVIEW_ENDPOINT = 'http://localhost:8000/preview'
  const RESET_ENDPOINT = 'http://localhost:8000/admin/reset'

  const [uploads, setUploads] = useState<UploadRecord[]>([])
  const [active, setActive] = useState<UploadRecord | null>(null)
  const [fields, setFields] = useState<FieldItem[]>([])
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

  const mapBackendFields = (backendFields: any[]): FieldItem[] => {
    const byName: Record<string, string> = {}
    ;(backendFields || []).forEach((field) => {
      byName[field.field_name] = field.corrected_value || field.extracted_value || ''
    })
    return [
      { name: 'Document Type', value: byName['Document Type'] || 'Unclassified', confidence: 0.93 },
      { name: 'Reference', value: byName['Reference'] || 'Not found', confidence: 0.86 },
      { name: 'Vendor', value: byName['Vendor'] || 'Unknown', confidence: 0.84 },
      { name: 'Document Date', value: byName['Document Date'] || 'Not found', confidence: 0.72 },
      { name: 'Amount', value: byName['Amount'] || 'Not found', confidence: 0.9 },
    ]
  }

  const loadOcr = async (doc: UploadRecord | null) => {
    if (!doc) return
    const response = await fetch(OCR_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: doc.id }),
    })
    if (!response.ok) return

    let backendFields: any[] = []
    try {
      const savedResponse = await fetch(`${FIELDS_ENDPOINT}/${doc.id}`)
      if (savedResponse.ok) {
        const savedData = await savedResponse.json()
        if (Array.isArray(savedData?.fields) && savedData.fields.length > 0) {
          backendFields = savedData.fields
        }
      }
    } catch {
      backendFields = []
    }

    if (backendFields.length === 0) {
      const extractResponse = await fetch(EXTRACT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: doc.id }),
      })
      if (!extractResponse.ok) return
      const extractData = await extractResponse.json()
      backendFields = Array.isArray(extractData?.fields) ? extractData.fields : []
    }

    setFields(mapBackendFields(backendFields))
  }

  useEffect(() => {
    loadUploads()
  }, [])

  useEffect(() => {
    loadOcr(active)
  }, [active])

  const handleReset = async () => {
    await fetch(RESET_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'YES' }),
    })
    setUploads([])
    setActive(null)
    setFields([])
  }

  return (
    <main className="ocr-eval">
      <header className="ocr-topbar">
        <div className="ocr-brand">
          <div className="ocr-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="ocr-brand-text">
            <span className="ocr-brand-title">AI²</span>
            <span className="ocr-brand-subtitle">AI-Assisted Financial System</span>
          </div>
        </div>
        <nav className="ocr-nav" aria-label="Primary">
          <Link to="/home">Home</Link>
          <Link to="/about">About</Link>
              <a href="#">Docs</a>
        </nav>
        <div className="ocr-actions">
          <button className="ocr-reset" type="button" onClick={handleReset}>
            Reset Database
          </button>
        </div>
      </header>

      <section className="ocr-layout">
        <div className="ocr-preview">
          <div className="ocr-preview-header">
            <div>
              <p>Document</p>
              <h2>{active ? active.filename : 'No document'}</h2>
            </div>
            <div className="ocr-status">Validated</div>
          </div>
          <div className="ocr-folder-grid">
            {['Disbursement Voucher', 'Payment Voucher'].map((label) => (
              <button
                key={label}
                type="button"
                className={`ocr-folder-card ${folderFilter === label ? 'active' : ''}`}
                onClick={() => {
                  setFolderFilter(label)
                  setShowFolder(true)
                  setModalSelection(0)
                }}
              >
                <span className="ocr-folder-icon" aria-hidden="true"></span>
                <span className="ocr-folder-label">{label}</span>
              </button>
            ))}
          </div>
          {active ? (
            <div className="ocr-document">
              <img
                className="ocr-preview-image"
                src={`${PREVIEW_ENDPOINT}/${active.id}`}
                alt={active.filename}
              />
            </div>
          ) : null}
        </div>
        {active ? (
          <aside className="ocr-fields">
            <div className="fields-header">
              <h3>Extracted Fields</h3>
              <span>{fields.length} fields</span>
            </div>
            <div className="fields-list">
              {fields.length === 0 ? (
                <div className="empty-fields">No OCR data yet.</div>
              ) : (
                fields.map((field) => (
                  <div key={field.name} className="field-card">
                    <div className="field-top">
                      <h4>{field.name}</h4>
                      <span
                        className={
                          field.confidence >= 0.9
                            ? 'conf high'
                            : field.confidence >= 0.7
                              ? 'conf med'
                              : 'conf low'
                        }
                      >
                        {(field.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="field-value">{field.value}</div>
                  </div>
                ))
              )}
            </div>
          </aside>
        ) : null}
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

export default OCREvaluation

