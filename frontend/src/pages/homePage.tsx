import { type ReactNode, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import logoAIsquared from '../assets/AI_assisted_Logo.png'
import assistantPreviewImage from '../assets/AIsquared.png'
import './homePage.css'

function HomePage() {
  const navigate = useNavigate()
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [activeModule, setActiveModule] = useState<
    | 'document'
    | 'assistant'
    | 'workflow'
    | 'governance'
    | 'integration'
    | 'mobilization'
    | 'dataset'
  >('document')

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
        <div className="assistant-shell">
          <div className="assistant-stage">
            <div className="assistant-stage-heading">
              <h2>AI ASSISTANT</h2>
              <p className="assistant-kicker">Ask smarter. Find faster.</p>
            </div>
            <div className="assistant-layout">
              <div className="assistant-preview">
                <div className="assistant-preview-card">
                  <img
                    src={assistantPreviewImage}
                    alt="Preview of the AI² Assistant interface"
                  />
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
        <div className="assistant-feature-list">
          <div className="assistant-feature-item">
            <h4>Chat Interface</h4>
            <p>
              Ask naturally and get context-aware answers from your documents,
              with memory to help you work faster.
            </p>
          </div>
          <div className="assistant-feature-item">
            <h4>Prompt Policies</h4>
            <p>
              Define and enforce prompt rules to ensure safe, consistent, and
              policy-aligned responses every time.
            </p>
          </div>
          <div className="assistant-feature-item">
            <h4>Source Linked Answers</h4>
            <p>
              Every response links to its source documents, enabling quick
              verification and easy audits.
            </p>
          </div>
          <div className="assistant-feature-item">
            <h4>Document Search</h4>
            <p>
              Instantly find invoices, vouchers, and contracts with smart search
              that understands incomplete or varied inputs.
            </p>
          </div>
          <div className="assistant-feature-item">
            <h4>Knowledge Lookup</h4>
            <p>
              Extract key facts and insights from your data to speed up audits,
              reporting, and anomaly detection.
            </p>
          </div>
          <div className="assistant-feature-item">
            <h4>Filters &amp; Facets</h4>
            <p>
              Quickly narrow results by vendor, date, amount, or type to find
              exactly what you need in seconds.
            </p>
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
          <button type="button">Role Based Access</button>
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
          <div className="home-panel">{moduleContent[activeModule]}</div>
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

