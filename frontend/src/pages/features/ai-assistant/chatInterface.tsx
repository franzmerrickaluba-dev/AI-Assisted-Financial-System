import { useState } from 'react'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import './chatInterface.css'

function ChatInterface() {
  const [activeAction, setActiveAction] = useState<'optimize' | 'execute' | 'analyze' | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [step, setStep] = useState<'idle' | 'optimize' | 'analyze' | 'execute'>('idle')
  const [message, setMessage] = useState('')
  const triggerAction = (action: 'optimize' | 'execute' | 'analyze') => {
    setActiveAction(action)
    setTimeout(() => setActiveAction(null), 1600)
  }

  const handleSend = () => {
    if (!message.trim()) return
    setIsProcessing(true)
    setStep('optimize')
    setMessage('')
    setTimeout(() => setStep('analyze'), 1200)
    setTimeout(() => setStep('execute'), 2400)
    setTimeout(() => {
      setIsProcessing(false)
      setStep('idle')
    }, 3600)
  }

  return (
    <main className="ai-command">
      <header className="ai-topbar">
        <div className="ai-brand">
          <img src={logoAIsquared} alt="AI²" />
          <div>
            <p>AI² Assistant</p>
            <span>Neural Grid: Active</span>
          </div>
        </div>
        <div className="ai-status">
          <span>Core Logic: 98%</span>
          <span>Data Streams: Stable</span>
        </div>
        <div className="ai-top-actions">
          <div className="ai-search">
            <input placeholder="Document search..." />
          </div>
          <button className="ai-gear" type="button" aria-label="Settings"></button>
          <button className="ai-avatar" type="button" aria-label="Profile"></button>
        </div>
      </header>

      <section className="ai-body">
        <aside className="ai-sidebar">
          <div className="ai-node">
            <p>Node: D1</p>
            <h4>AI Core Active</h4>
            <span>Operator: AI² • Session</span>
          </div>
          <nav className="ai-nav">
            <button type="button" className="active">
              Neural Grid
            </button>
            <button type="button">Core Logic</button>
            <button type="button">Data Streams</button>
            <button type="button">Sync Status</button>
            <button type="button">Archive</button>
          </nav>
          <div className="ai-panel tiny">
            <h5>Prompt Policies</h5>
            <div className="ai-pill">Safe Mode: ON</div>
            <div className="ai-pill">Citations: Enabled</div>
          </div>
        </aside>

        <section className="ai-main">
          <div className="ai-toolbar">
            <div className="ai-filter">
              <span>Filters</span>
              <button type="button">All Vendors</button>
              <button type="button">All Dates</button>
              <button type="button">Amount Range</button>
            </div>
            <button className="ai-funnel" type="button" aria-label="Filter"></button>
          </div>

          <div className="ai-grid">
            <div className="ai-panel conversation">
              <h3>Chat Box</h3>
              <div className="ai-chat blank"></div>
            </div>

            <div className="ai-panel graph">
              <h4>Chat History</h4>
              <div className="ai-card ai-empty"></div>
            </div>

            {isProcessing && (
              <div className="ai-panel telemetry">
                <h4>Processing</h4>
                <p className="ai-loading-title">AI Assistant is generating a response...</p>
                <div className="ai-loading-bar">
                  <span />
                </div>
                <p className="ai-loading-note">
                  This may take a few seconds depending on document size.
                </p>
              </div>
            )}
          </div>

          <div className="ai-bottom">
            <div className="ai-panel chart">
              <h4>Neural Flow Optimization Map</h4>
              <div className="ai-radar"></div>
            </div>
            <div className="ai-panel chart">
              <h4>Load Distribution</h4>
              <div className="ai-bars">
                <span />
                <span />
                <span />
                <span />
              </div>
            </div>
            <div className="ai-panel input">
              <input
                placeholder="Enter system command or query..."
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    handleSend()
                  }
                }}
              />
              <div className="ai-input-actions">
                <button type="button" onClick={() => triggerAction('optimize')}>
                  Optimize
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    triggerAction('execute')
                    handleSend()
                  }}
                >
                  Execute
                </button>
                <button type="button" onClick={() => triggerAction('analyze')}>
                  Analyze
                </button>
              </div>
              <div className="ai-action-status">
                <div className={step === 'optimize' ? 'active' : ''}>
                  <span>Optimize</span>
                  <span className={step === 'optimize' ? 'ai-spinner' : 'ai-dot'} />
                </div>
                <div className={step === 'execute' ? 'active' : ''}>
                  <span>Execute</span>
                  <span className={step === 'execute' ? 'ai-spinner' : 'ai-dot'} />
                </div>
                <div className={step === 'analyze' ? 'active' : ''}>
                  <span>Analyze</span>
                  <span className={step === 'analyze' ? 'ai-spinner' : 'ai-dot'} />
                </div>
              </div>
            </div>
          </div>
        </section>
      </section>
    </main>
  )
}

export default ChatInterface
