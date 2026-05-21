import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import logoAIsquared from '../assets/AI_assisted_Logo.png'
import chatInterfacePreviewGif from '../assets/home-chat-interface-preview.gif'
import promptPoliciesPreviewGif from '../assets/home-prompt-policies-preview.gif'
import documentSearchPreviewGif from '../assets/home-document-search-preview.gif'
import sourceLinkPreviewVideo from '../assets/sourcelink.mp4'
import { clearAuthSession, getCurrentIdentity, getDisplayNameFromIdentity } from '../auth/rbac'
import { CurrentUserAvatar } from '../components/ProfileAvatar'
import './homePage.css'

const documentFeatureCards = [
  {
    route: '/features/document-intake',
    label: 'Document Intake System',
    lines: ['Document Intake', 'System'],
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 7h8" />
        <path d="M6 12h8" />
        <path d="M6 17h5" />
        <path d="M14 10l4 4-4 4" />
        <rect x="4" y="4" width="16" height="16" rx="2" />
      </svg>
    ),
  },
  {
    route: '/features/ocr-evaluation',
    label: 'OCR Evaluation',
    lines: ['OCR Evaluation'],
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="7" y="5" width="10" height="14" rx="2" />
        <path d="M10 9h4" />
        <path d="M10 12h4" />
        <path d="M10 15h3" />
        <path d="M4 8v8" />
        <path d="M20 8v8" />
      </svg>
    ),
  },
  {
    route: '/features/document-classification',
    label: 'Document Classification',
    lines: ['Document', 'Classification'],
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 7h4v4H7z" />
        <path d="M13 13h4v4h-4z" />
        <path d="M7 13h4v4H7z" />
        <path d="M13 7h4v4h-4z" />
      </svg>
    ),
  },
  {
    route: '/features/field-extraction',
    label: 'Field Extraction Engine',
    lines: ['Field Extraction', 'Engine'],
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="8" y="8" width="8" height="8" rx="1.5" />
        <path d="M12 4v3" />
        <path d="M12 17v3" />
        <path d="M4 12h3" />
        <path d="M17 12h3" />
      </svg>
    ),
  },
  {
    route: '/features/review-correction',
    label: 'Review and Correction',
    lines: ['Review and', 'Correction'],
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="6" y="5" width="12" height="14" rx="2" />
        <path d="M9 9h6" />
        <path d="M9 12h6" />
        <path d="M9 15h4" />
        <path d="M16 8l2 2 3-3" />
      </svg>
    ),
  },
] as const

const workflowFeatureCards = [
  {
    label: 'Duplicate Detection',
    lines: ['Duplicate Detection'],
    route: '/features/duplicate-detection',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="7" width="10" height="10" rx="2" />
        <rect x="9" y="5" width="10" height="10" rx="2" />
      </svg>
    ),
  },
  {
    label: 'Missing Field Alerts',
    lines: ['Missing Field Alerts'],
    route: '/features/missing-field-alerts',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4 4 18h16L12 4Z" />
        <path d="M12 9v4" />
        <path d="M12 16h.01" />
      </svg>
    ),
  },
  {
    label: 'Mismatch Checks',
    lines: ['Mismatch Checks'],
    route: '/features/mismatch-checks',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 7h10" />
        <path d="M7 12h6" />
        <path d="M7 17h10" />
        <path d="M16 10l3 3" />
        <path d="M19 10l-3 3" />
      </svg>
    ),
  },
] as const

const governanceFeatureCards = [
  {
    label: 'Role Based Access',
    lines: ['Role Based Access'],
    route: '/features/role-based-access',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4 6 7v5c0 4 2.8 6.6 6 8 3.2-1.4 6-4 6-8V7l-6-3Z" />
        <path d="M12 10a2 2 0 1 0 0-.01" />
        <path d="M9.5 15c.7-1.1 1.5-1.6 2.5-1.6s1.8.5 2.5 1.6" />
      </svg>
    ),
  },
] as const

function HomePage() {
  const MISSING_ALERT_QUEUE_ENDPOINT = 'http://localhost:8000/missing-field-alerts/queue'
  const DUPLICATE_QUEUE_ENDPOINT = 'http://localhost:8000/duplicate-detection/queue'
  const navigate = useNavigate()
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [isNotificationOpen, setIsNotificationOpen] = useState(false)
  const [notificationStatus, setNotificationStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle')
  const [duplicateStatus, setDuplicateStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [missingAlerts, setMissingAlerts] = useState<
    Array<{
      id: number
      label: string
      vendor: string
      missing_count: number
      status: string
    }>
  >([])
  const [duplicateSummary, setDuplicateSummary] = useState<{ total: number }>({ total: 0 })
  const notificationMenuRef = useRef<HTMLDivElement | null>(null)
  const assistantFeatureListRef = useRef<HTMLDivElement | null>(null)
  const assistantFeatureRefs = useRef<Array<HTMLDivElement | null>>([])
  const [revealedAssistantFeatures, setRevealedAssistantFeatures] = useState<boolean[]>(
    () => Array(4).fill(false)
  )
  const [activeModule, setActiveModule] = useState<
    | 'document'
    | 'assistant'
    | 'workflow'
    | 'governance'
    | 'integration'
    | 'mobilization'
    | 'dataset'
  >('document')
  const identity = getCurrentIdentity()
  const displayName = getDisplayNameFromIdentity(identity)
  useEffect(() => {
    if (activeModule !== 'assistant') {
      setRevealedAssistantFeatures(Array(4).fill(false))
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          const index = Number((entry.target as HTMLElement).dataset.featureIndex)
          if (Number.isNaN(index)) return
          setRevealedAssistantFeatures((current) => {
            if (current[index]) return current
            const next = [...current]
            next[index] = true
            return next
          })
          observer.unobserve(entry.target)
        })
      },
      { threshold: 0.35 }
    )

    assistantFeatureRefs.current.forEach((item) => {
      if (item) observer.observe(item)
    })

    return () => observer.disconnect()
  }, [activeModule])

  const loadMissingAlerts = async () => {
    try {
      setNotificationStatus('loading')
      const response = await fetch(MISSING_ALERT_QUEUE_ENDPOINT)
      if (!response.ok) {
        throw new Error('Failed to load missing field alerts')
      }
      const data = await response.json()
      const queue = Array.isArray(data.queue) ? data.queue : []
      const unresolved = queue.filter(
        (item: { status?: string; missing_count?: number }) =>
          item.status !== 'RESOLVED' && Number(item.missing_count || 0) > 0
      )
      setMissingAlerts(unresolved)
      setNotificationStatus('ready')
    } catch {
      setNotificationStatus('error')
    }
  }

  const loadDuplicateSummary = async () => {
    try {
      setDuplicateStatus('loading')
      const response = await fetch(DUPLICATE_QUEUE_ENDPOINT)
      if (!response.ok) {
        throw new Error('Failed to load duplicate detection queue')
      }
      const data = await response.json()
      const total = Number(data?.queue?.total || 0)
      setDuplicateSummary({ total })
      setDuplicateStatus('ready')
    } catch {
      setDuplicateStatus('error')
    }
  }

  useEffect(() => {
    loadMissingAlerts()
    loadDuplicateSummary()
    const refreshTimer = window.setInterval(() => {
      loadMissingAlerts()
      loadDuplicateSummary()
    }, 15000)
    return () => window.clearInterval(refreshTimer)
  }, [])

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!notificationMenuRef.current) return
      if (!notificationMenuRef.current.contains(event.target as Node)) {
        setIsNotificationOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const moduleContent: Record<typeof activeModule, ReactNode> = {
    document: (
      <div className="home-panel-content">
        <h2>document-processing</h2>
        <p className="home-panel-subtitle">Features</p>
        <div className="feature-grid">
          {documentFeatureCards.map((card) => (
            <button
              key={card.route}
              type="button"
              className="feature-card-button"
              onClick={() => navigate(card.route)}
              aria-label={card.label}
            >
              <span className="feature-card-icon">{card.icon}</span>
              <span className="feature-card-label">
                {card.lines.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </span>
            </button>
          ))}
        </div>
        <p>
          Upload documents, extract key fields, validate results, and correct
          data in a single pipeline.
        </p>
      </div>
    ),
    assistant: (
      <div className="home-panel-content assistant-merge">
        <div className="assistant-hero-section assistant-area">
          <div className="assistant-shell">
            <div className="assistant-stage">
              <div className="assistant-stage-heading">
                <h2>AI ASSISTANT</h2>
                <p className="assistant-kicker">Ask smarter. Find faster.</p>
              </div>
              <div className="assistant-layout">
                <div className="assistant-preview">
                  <div className="assistant-preview-card">
                    <img src={chatInterfacePreviewGif} alt="AI Assistant UI preview" />
                  </div>
                </div>
                <div className="assistant-features">
                  <h3>Features</h3>
                  <ul>
                    <li>Chat Interface</li>
                    <li>Prompt Policies</li>
                    <li>Source Link Answers</li>
                    <li>Document Search &amp; Knowledge Lookup</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="assistant-cta"
            onClick={() => navigate('/features/ai-assistant/chat')}
          >
            Get Started
          </button>
        </div>
        <div
          ref={assistantFeatureListRef}
          className="assistant-feature-list"
        >
          <div
            className={`assistant-feature-item ${
              revealedAssistantFeatures[0] ? 'is-revealed' : ''
            } assistant-feature-chat-interface`}
            data-feature-index={0}
            ref={(node) => {
              assistantFeatureRefs.current[0] = node
            }}
          >
            <div className="assistant-feature-copy">
              <h4>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 14 }}>
                  Chat Interface
                </span>
              </h4>
              <p>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 44 }}>
                  Ask naturally and get context-aware answers
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 41 }}>
                  from your documents, with memory to help
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 20 }}>
                  you work faster.
                </span>
              </p>
            </div>
            <div className="assistant-feature-media assistant-feature-media-chat-interface">
              <img
                className="assistant-feature-media-image"
                src={chatInterfacePreviewGif}
                alt="Chat Interface photo and video preview"
              />
            </div>
          </div>
          <div
            className={`assistant-feature-item ${
              revealedAssistantFeatures[1] ? 'is-revealed' : ''
            } assistant-feature-prompt-policies`}
            data-feature-index={1}
            ref={(node) => {
              assistantFeatureRefs.current[1] = node
            }}
          >
            <div className="assistant-feature-copy">
              <h4>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 15 }}>
                  Prompt Policies
                </span>
              </h4>
              <p>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 40 }}>
                  Define and enforce prompt rules to ensure
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 37 }}>
                  safe, consistent, and policy-aligned
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 23 }}>
                  responses every time.
                </span>
              </p>
            </div>
            <div className="assistant-feature-media assistant-feature-media-prompt-policies">
              <img
                className="assistant-feature-media-image"
                src={promptPoliciesPreviewGif}
                alt="Prompt Policies preview"
              />
            </div>
          </div>
          <div
            className={`assistant-feature-item ${
              revealedAssistantFeatures[2] ? 'is-revealed' : ''
            } assistant-feature-source-linked-answers`}
            data-feature-index={2}
            ref={(node) => {
              assistantFeatureRefs.current[2] = node
            }}
          >
            <div className="assistant-feature-copy">
              <h4>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 21 }}>
                  Source Linked Answers
                </span>
              </h4>
              <p>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 45 }}>
                  Every response links to its source documents,
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 38 }}>
                  enabling quick verification and easy
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 7 }}>
                  audits.
                </span>
              </p>
            </div>
            <div className="assistant-feature-media assistant-feature-media-source-linked-answers">
              <video
                className="assistant-feature-media-image"
                src={sourceLinkPreviewVideo}
                autoPlay
                muted
                loop
                playsInline
              >
                Your browser does not support the source link preview video.
              </video>
            </div>
          </div>
          <div
            className={`assistant-feature-item ${
              revealedAssistantFeatures[3] ? 'is-revealed' : ''
            } assistant-feature-document-search`}
            data-feature-index={3}
            ref={(node) => {
              assistantFeatureRefs.current[3] = node
            }}
          >
            <div className="assistant-feature-copy">
              <h4>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 34 }}>
                  Document Search &amp; Knowledge Lookup
                </span>
              </h4>
              <p>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 43 }}>
                  Instantly find invoices, vouchers, and
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 45 }}>
                  contracts with smart search and extract key
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 43 }}>
                  insights from your data for faster review.
                </span>
              </p>
            </div>
            <div className="assistant-feature-media assistant-feature-media-document-search">
              <img
                className="assistant-feature-media-image"
                src={documentSearchPreviewGif}
                alt="Document Search and Knowledge Lookup preview"
              />
            </div>
          </div>
        </div>
      </div>
    ),
    workflow: (
      <div className="home-panel-content">
        <h2>Workflow and Exception Detection</h2>
        <p className="home-panel-subtitle">Features</p>
        <div className="feature-grid">
          {workflowFeatureCards.map((card) => (
            <button
              key={card.label}
              type="button"
              className="feature-card-button"
              onClick={() => navigate(card.route)}
              aria-label={card.label}
            >
              <span className="feature-card-icon">{card.icon}</span>
              <span className="feature-card-label">
                {card.lines.map((line: string) => (
                  <span key={line}>{line}</span>
                ))}
              </span>
            </button>
          ))}
        </div>
        <p>Detect anomalies and route exceptions for review.</p>
      </div>
    ),
    governance: (
      <div className="home-panel-content">
        <h2>Governance and Security</h2>
        <p className="home-panel-subtitle">Features</p>
        <div className="feature-grid">
          {governanceFeatureCards.map((card) => (
            <button
              key={card.label}
              type="button"
              className="feature-card-button"
              onClick={() => navigate(card.route)}
              aria-label={card.label}
            >
              <span className="feature-card-icon">{card.icon}</span>
              <span className="feature-card-label">
                {card.lines.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </span>
            </button>
          ))}
        </div>
        <p>
          Keep the system secure with role-based access, prompt version
          control, audit logs, and clear audit trails.
        </p>
      </div>
    ),
    integration: (
      <div className="home-panel-content">
        <h2>Integration and Demo</h2>
        <p className="home-panel-subtitle">Features</p>
        <div className="feature-grid">
          <button type="button">System Integration</button>
          <button type="button">Final Testing</button>
          <button type="button">Demo Presentation</button>
        </div>
        <p>Finalize the MVP and prepare stakeholder demos.</p>
      </div>
    ),
    mobilization: (
      <div className="home-panel-content">
        <h2>Project Mobilization</h2>
        <p className="home-panel-subtitle">Features</p>
        <div className="feature-grid">
          <button type="button" onClick={() => navigate('/features/repository-setup')}>Repository Setup</button>
          <button type="button" onClick={() => navigate('/features/task-board')}>Task Board</button>
          <button type="button" onClick={() => navigate('/features/document-taxonomy')}>Document Taxonomy</button>
        </div>
        <p>Establish governance, scope, and the working environment.</p>
      </div>
    ),
    dataset: (
      <div className="home-panel-content">
        <h2>Dataset Preparation</h2>
        <p className="home-panel-subtitle">Features</p>
        <div className="feature-grid">
          <button type="button">Collect Samples</button>
          <button type="button">Label Documents</button>
          <button type="button">Define Metadata</button>
        </div>
        <p>Build a clean dataset for training and testing.</p>
      </div>
    ),
  }

  return (
    <main className="home">
      <header className="home-topbar">
        <div className="home-brand">
          <div className="home-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="home-brand-text">
            <span className="home-brand-title">AI²</span>
            <span className="home-brand-subtitle">AI-Assisted Financial System</span>
          </div>
        </div>
        <nav className="home-nav" aria-label="Primary">
          <Link to="/home">Home</Link>
          <Link to="/about">About</Link>
              <a href="#">Docs</a>
        </nav>
        <div className="home-actions">
          <div className="home-notification-wrap" ref={notificationMenuRef}>
            <button
              className="home-notification"
              type="button"
              aria-label="Notifications"
              aria-expanded={isNotificationOpen}
              onClick={() => {
                setIsNotificationOpen((prev) => !prev)
                if (!isNotificationOpen) {
                  loadMissingAlerts()
                  loadDuplicateSummary()
                }
              }}
            >
              <svg
                className="home-notification-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M12 4a4 4 0 0 0-4 4v1.2c0 .8-.28 1.58-.8 2.16L6 12.8V14h12v-1.2l-1.2-1.44A3.36 3.36 0 0 1 16 9.2V8a4 4 0 0 0-4-4Z" />
                <path d="M10 16a2 2 0 1 0 4 0" />
              </svg>
              {missingAlerts.length > 0 || duplicateSummary.total > 0 ? (
                <span className="home-notification-badge" />
              ) : null}
            </button>
            {isNotificationOpen && (
              <div className="home-notification-menu">
                <div className="home-notification-menu-header">
                  <strong>Notifications</strong>
                  <span>{missingAlerts.length + Number(duplicateSummary.total || 0)}</span>
                </div>

                <div className="home-notification-menu-header" style={{ marginTop: 10 }}>
                  <strong>Duplicate Uploads</strong>
                  <span>{duplicateSummary.total}</span>
                </div>
                <div className="home-notification-menu-list">
                  {duplicateStatus === 'loading' && (
                    <p className="home-notification-empty">Loading duplicates...</p>
                  )}
                  {duplicateStatus === 'error' && (
                    <p className="home-notification-empty">Unable to load duplicates right now.</p>
                  )}
                  {duplicateStatus === 'ready' && duplicateSummary.total === 0 && (
                    <p className="home-notification-empty">No duplicate uploads.</p>
                  )}
                  {duplicateStatus === 'ready' && duplicateSummary.total > 0 && (
                    <button
                      type="button"
                      className="home-notification-item"
                      onClick={() => {
                        setIsNotificationOpen(false)
                        navigate('/features/duplicate-detection')
                      }}
                    >
                      <div>
                        <p>Duplicate Detection</p>
                        <span>Review and delete duplicate uploads</span>
                      </div>
                      <em>{duplicateSummary.total} flagged</em>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="home-notification-open-all"
                  onClick={() => {
                    setIsNotificationOpen(false)
                    navigate('/features/duplicate-detection')
                  }}
                >
                  Open Duplicate Detection
                </button>

                <div className="home-notification-menu-header">
                  <strong>Missing Field Alerts</strong>
                  <span>{missingAlerts.length}</span>
                </div>
                <div className="home-notification-menu-list">
                  {notificationStatus === 'loading' && (
                    <p className="home-notification-empty">Loading alerts...</p>
                  )}
                  {notificationStatus === 'error' && (
                    <p className="home-notification-empty">
                      Unable to load alerts right now.
                    </p>
                  )}
                  {notificationStatus === 'ready' && missingAlerts.length === 0 && (
                    <p className="home-notification-empty">
                      No missing field alerts.
                    </p>
                  )}
                  {missingAlerts.map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      className="home-notification-item"
                      onClick={() => {
                        setIsNotificationOpen(false)
                        navigate(`/features/missing-field-alerts?alertId=${alert.id}`)
                      }}
                    >
                      <div>
                        <p>{alert.label}</p>
                        <span>{alert.vendor}</span>
                      </div>
                      <em>{alert.missing_count} missing</em>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="home-notification-open-all"
                  onClick={() => {
                    setIsNotificationOpen(false)
                    navigate('/features/missing-field-alerts')
                  }}
                >
                  Open Missing Field Alerts
                </button>
              </div>
            )}
          </div>
          <button
            className="home-profile"
            type="button"
            aria-label="Profile"
            onClick={() => {
              setIsProfileOpen((prev) => {
                return !prev
              })
            }}
          >
            <CurrentUserAvatar className="home-profile-initials" ariaLabel="Profile" />
          </button>
          {isProfileOpen && (
            <div className="home-profile-menu">
              <p className="home-profile-name">{displayName || 'Viewer'}</p>
              <div className="home-profile-actions">
                <button
                  className="home-settings-trigger"
                  type="button"
                  aria-label="Open settings"
                  onClick={() => {
                    setIsProfileOpen(false)
                    navigate('/settings')
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="home-settings-icon">
                    <path d="M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z" />
                    <path d="M4.9 13.2v-2.4l2-.5c.2-.6.5-1.1.9-1.6L6.7 7l1.7-1.7 1.7 1.1c.5-.3 1-.6 1.6-.8l.5-2h2.4l.5 2c.6.2 1.1.5 1.6.8l1.7-1.1L20.3 7l-1.1 1.7c.4.5.7 1 .9 1.6l2 .5v2.4l-2 .5c-.2.6-.5 1.1-.9 1.6l1.1 1.7-1.7 1.7-1.7-1.1c-.5.3-1 .6-1.6.8l-.5 2h-2.4l-.5-2c-.6-.2-1.1-.5-1.6-.8l-1.7 1.1-1.7-1.7 1.1-1.7c-.4-.5-.7-1-.9-1.6l-2-.5Z" />
                  </svg>
                </button>
                <button
                  className="home-logout"
                  type="button"
                  onClick={() => {
                    clearAuthSession()
                    setIsProfileOpen(false)
                    navigate('/login')
                  }}
                >
                  Log out
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <section className="home-layout">
        <div className="home-left">
          <div
            className={`home-panel ${
              activeModule === 'assistant' ? 'home-panel-assistant' : ''
            }`}
          >
            {moduleContent[activeModule]}
          </div>
        </div>
        <aside className="home-right">
          <div className="home-right-panel">
            <p className="home-right-title">Modules</p>
            <div className="home-right-buttons">
              <button
                type="button"
                className={activeModule === 'document' ? 'active' : ''}
                onClick={() => setActiveModule('document')}
              >
                document-processing
              </button>
              <button
                type="button"
                className={activeModule === 'assistant' ? 'active' : ''}
                onClick={() => setActiveModule('assistant')}
              >
                Internal AI Assistant
              </button>
              <button
                type="button"
                className={activeModule === 'workflow' ? 'active' : ''}
                onClick={() => setActiveModule('workflow')}
              >
                Workflow and Exception Detection
              </button>
              <button
                type="button"
                className={activeModule === 'governance' ? 'active' : ''}
                onClick={() => setActiveModule('governance')}
              >
                Governance and Security
              </button>
              <button
                type="button"
                className={activeModule === 'integration' ? 'active' : ''}
                onClick={() => setActiveModule('integration')}
              >
                Integration and Demo
              </button>
              <button
                type="button"
                className={activeModule === 'mobilization' ? 'active' : ''}
                onClick={() => setActiveModule('mobilization')}
              >
                Project Mobilization
              </button>
              <button
                type="button"
                className={activeModule === 'dataset' ? 'active' : ''}
                onClick={() => setActiveModule('dataset')}
              >
                Dataset Preparation
              </button>
            </div>
          </div>
        </aside>
      </section>
    </main>
  )
}

export default HomePage
