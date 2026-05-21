import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import { CurrentUserAvatar } from '../../../components/ProfileAvatar'
import './documentIntake.css'

function DocumentIntake() {
  const OCR_ENDPOINT = 'http://localhost:8000/ocr'
  const EXTRACT_ENDPOINT = 'http://localhost:8000/extract-fields'
  const UPLOADS_ENDPOINT = 'http://localhost:8000/uploads'
  const DELETE_UPLOAD_ENDPOINT = 'http://localhost:8000/uploads'
  const MISSING_BY_DOCUMENT_ENDPOINT = 'http://localhost:8000/missing-field-alerts/by-document'
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const bulkFileInputRef = useRef<HTMLInputElement | null>(null)
  const navigate = useNavigate()
  const [meta, setMeta] = useState({
    type: '',
    vendor: '',
    date: '',
    amount: '',
    reference: '',
    status: 'Pending',
  })
  const [recentUploads, setRecentUploads] = useState<
    { id?: number | null; name: string; type: string; status: string; time: string; size: number }[]
  >([])
  const [deletingUploadIds, setDeletingUploadIds] = useState<Set<number>>(() => new Set())
  const [showOcrText, setShowOcrText] = useState(false)
  const [ocrText, setOcrText] = useState('')
  const [isBulkUploading, setIsBulkUploading] = useState(false)
  const [missingAlertNotification, setMissingAlertNotification] = useState<{
    open: boolean
    alertId: number | null
    label: string
    vendor: string
    missingFields: string[]
  }>({
    open: false,
    alertId: null,
    label: '',
    vendor: '',
    missingFields: [],
  })

  const inferType = (name: string) => {
    const upper = name.toUpperCase()
    if (upper.includes('INV')) return 'Invoice'
    if (upper.includes('VCH') || upper.includes('VOUCH')) return 'Voucher'
    if (upper.includes('PO')) return 'Purchase Order'
    return 'Unclassified'
  }

  const inferRef = (name: string) => {
    const base = name.replace(/\.[^.]+$/, '')
    return base || 'REF-0001'
  }

  const extractFields = (text: string) => {
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    const upperLines = lines.map((line) => line.toUpperCase())

    const type = upperLines.some((line) => line.includes('PAYMENT VOUCHER'))
      ? 'Payment Voucher'
      : upperLines.some((line) => line.includes('DISBURSEMENT VOUCHER'))
        ? 'Disbursement Voucher'
        : upperLines.some((line) => line.includes('VOUCHER'))
          ? 'Voucher'
          : upperLines.some((line) => line.includes('INVOICE'))
            ? 'Invoice'
            : upperLines.some((line) => line.includes('PURCHASE ORDER'))
              ? 'Purchase Order'
              : ''

    const pvLine =
      lines.find((line) =>
        line.toUpperCase().includes('PV') && line.toUpperCase().includes('NO')
      ) ?? ''
    const refMatch =
      pvLine || (text.match(/(INV|PV|PO|VCH)[-\\s]?[0-9]+/i)?.[0] ?? '')

    const dateMatch =
      text.match(
        /(\\b\\d{4}[-/]\\d{2}[-/]\\d{2}\\b)|(\\b\\d{1,2}\\s+[A-Za-z]+\\s+\\d{4}\\b)/i
      )?.[0] ?? ''

    const amountHintTokens = ['TOTAL', 'AMOUNT', 'THE SUM OF', 'CHEQUE AMOUNT', 'PHP', '₱']
    const referenceTokens = ['CV NUMBER', 'CV NO', 'PV NO', 'REFERENCE', 'REF NO', 'APV', 'CHECK NO']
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
        .filter((value) => value.length > 0 && /^\d+(?:\.\d+)?$/.test(value) && Number(value) >= 1000)

    const disbursementPriorityLines = lines.flatMap((line, index) => {
      const upper = line.toUpperCase()
      if (!upper.includes('CHEQUE AMOUNT') && !upper.includes('AMOUNT') && !upper.includes('TOTAL')) {
        return []
      }
      return [line, lines[index + 1] ?? '', lines[index + 2] ?? '']
    })

    const amountLineCandidates = lines.filter((line) => {
      const upper = line.toUpperCase()
      const looksLikeReference = referenceTokens.some((token) => upper.includes(token))
      const looksLikeAmount = amountHintTokens.some((token) => upper.includes(token))
      return looksLikeAmount || !looksLikeReference
    })
    const amountMatches = [
      ...disbursementPriorityLines.flatMap((line) => extractAmounts(line)),
      ...amountLineCandidates.flatMap((line) => extractAmounts(line)),
    ]
    const amount =
      amountMatches
        .filter((value) => value.length > 0)
        .sort((a, b) => b.length - a.length)[0] ?? ''

    const vendor =
      upperLines.find((line) =>
        ['CORP', 'CORPORATION', 'INC', 'LTD', 'LLC', 'COMPANY'].some((tag) =>
          line.includes(tag)
        )
      ) ?? lines[0] ?? ''

    return { type, vendor, date: dateMatch, amount, reference: refMatch }
  }

  const loadUploads = async () => {
    try {
      const response = await fetch(UPLOADS_ENDPOINT)
      if (!response.ok) return
      const data = await response.json()
      setRecentUploads(
        (data.uploads || []).map((item: any) => ({
          id: item.id,
          name: item.filename,
          type: item.folder ?? 'Other Documents',
          status: 'Stored',
          time: new Date(item.created_at).toLocaleString(),
          size: item.size,
        }))
      )
    } catch {
      // Ignore in demo mode.
    }
  }

  const deleteUpload = async (uploadId: number) => {
    const shouldDelete = window.confirm('Delete this uploaded file? This cannot be undone.')
    if (!shouldDelete) return

    setDeletingUploadIds((current) => {
      const next = new Set(current)
      next.add(uploadId)
      return next
    })

    try {
      const response = await fetch(`${DELETE_UPLOAD_ENDPOINT}/${uploadId}`, { method: 'DELETE' })
      if (!response.ok) {
        throw new Error('Failed to delete upload')
      }
      await loadUploads()
    } catch {
      await loadUploads()
    } finally {
      setDeletingUploadIds((current) => {
        const next = new Set(current)
        next.delete(uploadId)
        return next
      })
    }
  }

  const today = () => {
    const d = new Date()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${d.getFullYear()}-${mm}-${dd}`
  }

  const processFile = async (file: File) => {
    const type = inferType(file.name)
    const reference = inferRef(file.name)
    setMeta({
      type,
      vendor: 'Extracting...',
      date: today(),
      amount: '',
      reference,
      status: 'Pending',
    })
    setRecentUploads((prev) => [
      {
        id: null,
        name: file.name,
        type,
        status: 'Pending',
        time: 'just now',
        size: file.size,
      },
      ...prev,
    ])

    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch(OCR_ENDPOINT, { method: 'POST', body: form })
      if (!response.ok) {
        throw new Error('OCR failed')
      }
      const data = await response.json()
      let extracted = extractFields(data.text || '')
      const normalizeDigits = (value: string) => value.replace(/\D/g, '')
      const chooseSafeAmount = (
        amountValue: string,
        referenceValue: string,
        fallbackAmount: string
      ) => {
        const amountDigits = normalizeDigits(amountValue)
        const referenceDigits = normalizeDigits(referenceValue)
        const fallbackDigits = normalizeDigits(fallbackAmount)
        const sameAsReference =
          amountDigits.length > 0 &&
          referenceDigits.length > 0 &&
          amountDigits === referenceDigits

        if (sameAsReference && fallbackDigits && fallbackDigits !== referenceDigits) {
          return fallbackAmount
        }
        return amountValue
      }
      if (data.record?.id) {
        setOcrText(data.text || '')
      }
      if (data.record?.id) {
        try {
          const extractRes = await fetch(EXTRACT_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: data.record.id }),
          })
          if (extractRes.ok) {
            const extractData = await extractRes.json()
            const byName: Record<string, string> = {}
            ;(extractData.fields || []).forEach((field: any) => {
              byName[field.field_name] = field.extracted_value || ''
            })
            extracted = {
              type: byName['Document Type'] || extracted.type,
              vendor: byName['Vendor'] || extracted.vendor,
              date: byName['Document Date'] || extracted.date,
              amount: chooseSafeAmount(
                byName['Amount'] || extracted.amount,
                byName['Reference'] || extracted.reference,
                extracted.amount
              ),
              reference: byName['Reference'] || extracted.reference,
            }
          }
        } catch {
          // fallback to local extraction
        }
      }

      if (data.record?.id) {
        try {
          const alertResponse = await fetch(`${MISSING_BY_DOCUMENT_ENDPOINT}/${data.record.id}`)
          if (alertResponse.ok) {
            const alertData = await alertResponse.json()
            const alert = alertData.alert
            const missingFields = alert?.missing_fields || []
            if (Array.isArray(missingFields) && missingFields.length > 0) {
              setMissingAlertNotification({
                open: true,
                alertId: alert?.id ?? null,
                label: alert?.label || file.name,
                vendor: alert?.vendor || 'Unknown',
                missingFields,
              })
            }
          }
        } catch {
          // Ignore notification fetch errors so upload flow stays smooth.
        }
      }

      setMeta((prev) => ({
        ...prev,
        type: extracted.type || prev.type,
        vendor: extracted.vendor || prev.vendor,
        date: extracted.date || prev.date,
        amount: extracted.amount || prev.amount,
        reference: extracted.reference || prev.reference,
      }))
      loadUploads()
    } catch {
      setMeta((prev) => ({ ...prev, vendor: prev.vendor || 'Manual entry' }))
      setRecentUploads((prev) =>
        prev.map((item, index) =>
          index === 0 && item.name === file.name ? { ...item, status: 'Failed' } : item
        )
      )
    }
  }

  const handleFiles = async (files: FileList | null, mode: 'single' | 'bulk' = 'single') => {
    if (!files || files.length === 0) return

    const fileList = Array.from(files)
    const filesToProcess = mode === 'single' ? fileList.slice(0, 1) : fileList

    if (mode === 'bulk') {
      setIsBulkUploading(true)
    }

    try {
      for (const file of filesToProcess) {
        await processFile(file)
      }
    } finally {
      if (mode === 'bulk') {
        setIsBulkUploading(false)
      }
    }
  }

  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow
    const previousHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousHtmlOverflow
    }
  }, [])

  useEffect(() => {
    loadUploads()
  }, [])
  return (
    <main className="intake">
      <header className="intake-topbar">
        <div className="intake-brand">
          <div className="intake-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="intake-brand-text">
            <span className="intake-brand-title">AI²</span>
            <span className="intake-brand-subtitle">AI-Assisted Financial System</span>
          </div>
        </div>
        <nav className="intake-nav" aria-label="Primary">
          <Link to="/home">Home</Link>
          <Link to="/about">About</Link>
          <a href="#">Docs</a>
        </nav>
        <div className="intake-actions">
          <button className="intake-profile" type="button" aria-label="Profile">
            <CurrentUserAvatar className="intake-profile-avatar" ariaLabel="Current user profile" />
          </button>
        </div>
      </header>

      <section className="intake-shell">
        <div className="intake-header">
          <div>
            <h1>Document Intake</h1>
            <p>Upload and register incoming financial documents.</p>
          </div>
          <div className="intake-header-actions">
            <button
              type="button"
              className="btn ghost"
              onClick={() => bulkFileInputRef.current?.click()}
              disabled={isBulkUploading}
            >
              {isBulkUploading ? 'Uploading...' : 'Bulk Upload'}
            </button>
            <button
              type="button"
              className="btn solid"
              onClick={() => fileInputRef.current?.click()}
            >
              Upload Files
            </button>
          </div>
        </div>

        <div className="intake-grid">
          <section className="intake-panel upload">
            <h2>Upload</h2>
            <div
              className="dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                handleFiles(event.dataTransfer.files)
              }}
            >
              <p>Drag and drop files here</p>
              <span>PDF, JPG, PNG up to 20MB</span>
              <button type="button" className="btn ghost">
                Select Files
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              className="hidden-file-input"
              onChange={(event) => handleFiles(event.target.files, 'single')}
            />
            <input
              ref={bulkFileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              multiple
              className="hidden-file-input"
              onChange={(event) => handleFiles(event.target.files, 'bulk')}
            />
            <div className="upload-meta">
              <div>
                <label>Document Type</label>
                <input
                  placeholder="Invoice, Voucher, PO"
                  value={meta.type}
                  onChange={(event) =>
                    setMeta((prev) => ({ ...prev, type: event.target.value }))
                  }
                />
              </div>
              <div>
                <label>Vendor</label>
                <input
                  placeholder="Vendor name"
                  value={meta.vendor}
                  onChange={(event) =>
                    setMeta((prev) => ({ ...prev, vendor: event.target.value }))
                  }
                />
              </div>
              <div>
                <label>Document Date</label>
                <input
                  placeholder="YYYY-MM-DD"
                  value={meta.date}
                  onChange={(event) =>
                    setMeta((prev) => ({ ...prev, date: event.target.value }))
                  }
                />
              </div>
              <div>
                <label>Amount</label>
                <input
                  placeholder="0.00"
                  value={meta.amount}
                  onChange={(event) =>
                    setMeta((prev) => ({ ...prev, amount: event.target.value }))
                  }
                />
              </div>
              <div>
                <label>Reference No.</label>
                <input
                  placeholder="INV-0001"
                  value={meta.reference}
                  onChange={(event) =>
                    setMeta((prev) => ({ ...prev, reference: event.target.value }))
                  }
                />
              </div>
              <div>
                <label>Status</label>
                <select
                  value={meta.status}
                  onChange={(event) =>
                    setMeta((prev) => ({ ...prev, status: event.target.value }))
                  }
                >
                  <option>Pending</option>
                  <option>Submitted</option>
                  <option>Needs Review</option>
                </select>
              </div>
            </div>
            <div className="intake-ocr-debug">
              <button
                type="button"
                className="btn ghost"
                onClick={() => setShowOcrText((prev) => !prev)}
              >
                {showOcrText ? 'Hide OCR Text' : 'Show OCR Text'}
              </button>
              {showOcrText && (
                <pre className="ocr-text">
                  {ocrText || 'No OCR text yet. Upload a document to see the OCR output.'}
                </pre>
              )}
            </div>
          </section>

          <section className="intake-panel recent">
            <h2>Recent Uploads</h2>
            <table>
              <thead>
                <tr>
                  <th>Filename</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Uploaded</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentUploads.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No uploads yet</td>
                  </tr>
                ) : (
                  recentUploads.map((item, index) => (
                    <tr key={`${item.name}-${index}`}>
                      <td>{item.name}</td>
                      <td>{item.type}</td>
                      <td>{item.status}</td>
                      <td>{item.time}</td>
                      <td>
                        <button
                          type="button"
                          className="intake-trash"
                          aria-label={`Delete ${item.name}`}
                          disabled={!item.id || deletingUploadIds.has(item.id)}
                          onClick={() => {
                            if (!item.id) return
                            deleteUpload(item.id)
                          }}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm1 6h2v9h-2V9Zm4 0h2v9h-2V9ZM7 9h2v9H7V9Z" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          <section className="intake-panel rules">
            <h2>Intake Rules</h2>
            <ul>
              <li>Invoice number is required for all invoices.</li>
              <li>Duplicate file names are flagged for review.</li>
              <li>Auto-tag documents based on vendor + date.</li>
              <li>Max file size: 20MB per document.</li>
            </ul>
            <div className="rules-status">
              <span>Traceability</span>
              <strong>Enabled</strong>
            </div>
          </section>
        </div>
      </section>

      {missingAlertNotification.open && (
        <div className="missing-alert-overlay" role="dialog" aria-modal="true">
          <section className="missing-alert-window">
            <div className="missing-alert-header">
              <h3>Missing Field Alert</h3>
              <button
                type="button"
                className="missing-alert-close"
                onClick={() =>
                  setMissingAlertNotification((prev) => ({ ...prev, open: false }))
                }
                aria-label="Close missing field alert"
              >
                ×
              </button>
            </div>
            <p className="missing-alert-subtitle">
              <strong>{missingAlertNotification.label}</strong> from{' '}
              <strong>{missingAlertNotification.vendor}</strong> has missing extracted fields.
            </p>
            <div className="missing-alert-list">
              {missingAlertNotification.missingFields.map((field) => (
                <span key={field} className="missing-alert-chip">
                  {field}
                </span>
              ))}
            </div>
            <div className="missing-alert-actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() =>
                  setMissingAlertNotification((prev) => ({ ...prev, open: false }))
                }
              >
                Dismiss
              </button>
              <button
                type="button"
                className="btn solid"
                onClick={() => {
                  const alertId = missingAlertNotification.alertId
                  setMissingAlertNotification((prev) => ({ ...prev, open: false }))
                  navigate(
                    alertId
                      ? `/features/missing-field-alerts?alertId=${alertId}`
                      : '/features/missing-field-alerts'
                  )
                }}
              >
                Open Alert Workspace
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

export default DocumentIntake







