import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './mobilization.css'

interface FileRecord {
  id: number
  filename: string
  folder: string
  size: number
  created_at: string
}

export default function RepositorySetup() {
  const [folders, setFolders] = useState<Record<string, FileRecord[]>>({})
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    fetch('http://localhost:8000/api/repository/files')
      .then(res => res.json())
      .then(data => {
        setFolders(data.folders)
        setLoading(false)
      })
      .catch(err => {
        console.error('Failed to fetch files:', err)
        setLoading(false)
      })
  }, [])

  const FolderIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
    </svg>
  )

  const FileIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  )

  const BackIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m15 18-6-6 6-6"/>
    </svg>
  )

  return (
    <div className="mobilization-page">
      <header className="mobilization-header">
        <button onClick={() => navigate('/home')} className="back-button">
          <BackIcon /> Back to Home
        </button>
        <h1>Repository Setup</h1>
        <p>A centralized library for all processed financial documents, vouchers, and records.</p>
      </header>

      <div className="mobilization-content">
        {loading ? (
          <div className="loading-state">
            <div className="spinner"></div>
            Searching library...
          </div>
        ) : Object.keys(folders).length === 0 ? (
          <div className="empty-state">
            <FolderIcon />
            <p>No documents found in the repository.</p>
          </div>
        ) : (
          <div className="folder-grid">
            {Object.entries(folders).map(([folderName, files], index) => (
              <div key={folderName} className="folder-card" style={{ animationDelay: `${index * 0.1}s` }}>
                <div className="folder-icon">
                  <FolderIcon />
                </div>
                <div className="folder-info">
                  <h3>{folderName}</h3>
                  <p>{files.length} documents identified</p>
                </div>
                <div className="file-list">
                  {files.map(file => (
                    <div key={file.id} className="file-item">
                      <div className="file-icon-small">
                        <FileIcon />
                      </div>
                      <div className="file-details">
                        <span className="file-name">{file.filename}</span>
                        <span className="file-meta">
                          {(file.size / 1024).toFixed(1)} KB • {new Date(file.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
