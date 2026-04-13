import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import logoAIsquared from '../assets/AI_assisted_Logo.png'
import chatInterfacePreviewGif from '../assets/home-chat-interface-preview.gif'
import promptPoliciesPreviewGif from '../assets/home-prompt-policies-preview.gif'
import documentSearchPreviewGif from '../assets/home-document-search-preview.gif'
import './homePage.css'

function HomePage() {
  const navigate = useNavigate()
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const assistantFeatureListRef = useRef<HTMLDivElement | null>(null)
  const assistantFeatureRefs = useRef<Array<HTMLDivElement | null>>([])
  const [revealedAssistantFeatures, setRevealedAssistantFeatures] = useState<boolean[]>(
    () => Array(6).fill(false)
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

  useEffect(() => {
    if (activeModule !== 'assistant') {
      setRevealedAssistantFeatures(Array(6).fill(false))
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

  const moduleContent: Record<typeof activeModule, ReactNode> = {
    document: (
      <div className="home-panel-content">
        <h2>document-processing</h2>
        <p className="home-panel-subtitle">Features</p>
        <div className="feature-grid">
          <button
            type="button"
            onClick={() => navigate('/features/document-intake')}
          >
            Document Intake System
          </button>
          <button
            type="button"
            onClick={() => navigate('/features/ocr-evaluation')}
          >
            OCR Evaluation
          </button>
          <button
            type="button"
            onClick={() => navigate('/features/document-classification')}
          >
            Document Classification
          </button>
          <button
            type="button"
            onClick={() => navigate('/features/field-extraction')}
          >
            Field Extraction Engine
          </button>
          <button
            type="button"
            onClick={() => navigate('/features/review-correction')}
          >
            Review and Correction
          </button>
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
                    <li>Document Search</li>
                    <li>Knowledge Look</li>
                    <li>Filters Facets</li>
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
            } assistant-feature-chat-interface assistant-area`}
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
            } assistant-feature-prompt-policies assistant-area`}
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
            } assistant-feature-source-linked-answers assistant-area`}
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
              Photo/video preview
            </div>
          </div>
          <div
            className={`assistant-feature-item ${
              revealedAssistantFeatures[3] ? 'is-revealed' : ''
            } assistant-feature-document-search assistant-area`}
            data-feature-index={3}
            ref={(node) => {
              assistantFeatureRefs.current[3] = node
            }}
          >
            <div className="assistant-feature-copy">
              <h4>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 15 }}>
                  Document Search
                </span>
              </h4>
              <p>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 39 }}>
                  Instantly find invoices, vouchers, and
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 45 }}>
                  contracts with smart search that understands
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 29 }}>
                  incomplete or varied inputs.
                </span>
              </p>
            </div>
            <div className="assistant-feature-media assistant-feature-media-document-search">
              <img
                className="assistant-feature-media-image"
                src={documentSearchPreviewGif}
                alt="Document Search preview"
              />
            </div>
          </div>
          <div
            className={`assistant-feature-item ${
              revealedAssistantFeatures[4] ? 'is-revealed' : ''
            } assistant-feature-knowledge-lookup assistant-area`}
            data-feature-index={4}
            ref={(node) => {
              assistantFeatureRefs.current[4] = node
            }}
          >
            <div className="assistant-feature-copy">
              <h4>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 16 }}>
                  Knowledge Lookup
                </span>
              </h4>
              <p>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 44 }}>
                  Extract key facts and insights from your data
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 41 }}>
                  to speed up audits, reporting, and anomaly
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 10 }}>
                  detection.
                </span>
              </p>
            </div>
            <div className="assistant-feature-media assistant-feature-media-knowledge-lookup">
              Photo/video preview
            </div>
          </div>
          <div
            className={`assistant-feature-item ${
              revealedAssistantFeatures[5] ? 'is-revealed' : ''
            } assistant-feature-filters-facets assistant-area`}
            data-feature-index={5}
            ref={(node) => {
              assistantFeatureRefs.current[5] = node
            }}
          >
            <div className="assistant-feature-copy">
              <h4>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 17 }}>
                  Filters &amp; Facets
                </span>
              </h4>
              <p>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 40 }}>
                  Quickly narrow results by vendor, date,
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 41 }}>
                  amount, or type to find exactly what
                </span>
                <span className="assistant-type-line" style={{ ['--chars' as string]: 22 }}>
                  you need in seconds.
                </span>
              </p>
            </div>
            <div className="assistant-feature-media assistant-feature-media-filters-facets">
              Photo/video preview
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
          <button type="button">Duplicate Detection</button>
          <button type="button">Missing Field Alerts</button>
          <button
            type="button"
            onClick={() => navigate('/features/mismatch-checks')}
          >
            Mismatch Checks
          </button>
        </div>
        <p>Detect anomalies and route exceptions for review.</p>
      </div>
    ),
    governance: (
      <div className="home-panel-content">
        <h2>Governance and Security</h2>
        <p className="home-panel-subtitle">Features</p>
        <div className="feature-grid">
          <button
            type="button"
            onClick={() => navigate('/features/role-based-access')}
          >
            Role Based Access
          </button>
          <button type="button">Audit Logs</button>
          <button type="button">Prompt Versioning</button>
        </div>
        <p>Keep the system secure with roles, logs, and audit trails.</p>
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
          <button type="button">Repository Setup</button>
          <button type="button">Task Board</button>
          <button type="button">Document Taxonomy</button>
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
          <a href="#">Solutions</a>
        </nav>
        <div className="home-actions">
          <button
            className="home-profile"
            type="button"
            aria-label="Profile"
            onClick={() => setIsProfileOpen((prev) => !prev)}
          >
            <span className="home-profile-dot"></span>
          </button>
          {isProfileOpen && (
            <div className="home-profile-menu">
              <p className="home-profile-name">Username</p>
              <button className="home-logout" type="button">
                Log out
              </button>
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
