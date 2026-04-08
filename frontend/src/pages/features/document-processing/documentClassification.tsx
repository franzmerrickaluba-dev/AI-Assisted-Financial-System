import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import './documentClassification.css'

type UploadRecord = {
  id: number
  filename: string
  folder?: string
  created_at?: string
}

function DocumentClassification() {
  const UPLOADS_ENDPOINT = 'http://localhost:8000/uploads'
  const CLASSIFY_ENDPOINT = 'http://localhost:8000/classify/run'

  const [uploads, setUploads] = useState<UploadRecord[]>([])
  const [status, setStatus] = useState('')

  const loadUploads = async () => {
    const response = await fetch(UPLOADS_ENDPOINT)
    if (!response.ok) return
    const data = await response.json()
    setUploads(data.uploads || [])
  }

  useEffect(() => {
    loadUploads()
  }, [])

  const runClassification = async () => {
    setStatus('Running classification...')
    await fetch(CLASSIFY_ENDPOINT, { method: 'POST' })
    await loadUploads()
    setStatus('Classification complete.')
  }

  return (
    <main className="doc-class">
      <header className="doc-topbar">
        <div className="doc-brand">
          <div className="doc-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="doc-brand-text">
            <span className="doc-brand-title">AI2</span>
            <span className="doc-brand-subtitle">AI-Assisted Financial System</span>
          </div>
        </div>
        <nav className="doc-nav" aria-label="Primary">
          <Link to="/home">Home</Link>
          <Link to="/about">About</Link>
          <a href="#">Solutions</a>
        </nav>
        <div className="doc-actions">
          <button className="doc-run" type="button" onClick={runClassification}>
            Run Classification
          </button>
          <button
            className="doc-reset"
            type="button"
            onClick={async () => {
              await fetch('http://localhost:8000/admin/reset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ confirm: 'YES' }),
              })
              setUploads([])
              setStatus('Database cleared.')
            }}
          >
            Reset Database
          </button>
        </div>
      </header>

      <section className="doc-layout">
        <div className="doc-rules">
          <h2>Classification Rules</h2>
          <ul>
            <li>If OCR text or filename contains "manual", assign Payment Voucher.</li>
            <li>If OCR text or filename contains "voucher" or "disbursement", assign Disbursement Voucher.</li>
            <li>Otherwise place into Other Documents.</li>
          </ul>
          <p className="doc-status">{status}</p>
        </div>
        <div className="doc-list">
          <h3>Document Queue</h3>
          <div className="doc-table">
            {uploads.length === 0 ? (
              <div className="doc-empty">No documents found.</div>
            ) : (
              uploads.map((item) => (
                <div key={item.id} className="doc-row">
                  <div>
                    <p>{item.filename}</p>
                    <span>{item.created_at ? new Date(item.created_at).toLocaleString() : ''}</span>
                  </div>
                  <span className="doc-folder">{item.folder || 'Other Documents'}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </main>
  )
}

export default DocumentClassification
