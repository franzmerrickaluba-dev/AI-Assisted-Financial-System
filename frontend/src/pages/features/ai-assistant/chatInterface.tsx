import { useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import logoAIsquared from '../../../assets/AI_assisted_Logo.png'
import './chatInterface.css'

type ChatMessage = {
  id: number
  role: 'assistant' | 'user'
  title?: string
  text: string
  meta?: string
}

function ChatInterface() {
  const RAG_CHAT_ENDPOINT = 'http://localhost:8000/api/rag/chat'
  const [activeAction, setActiveAction] = useState<
    'optimize' | 'execute' | 'analyze' | null
  >(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [step, setStep] = useState<
    'idle' | 'optimize' | 'analyze' | 'execute' | 'done'
  >('idle')
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const triggerAction = (action: 'optimize' | 'execute' | 'analyze') => {
    setActiveAction(action)
    setTimeout(() => setActiveAction(null), 1600)
  }

  const startProcessing = () => {
    setIsProcessing(true)
    setStep('optimize')
    const analyzeTimer = window.setTimeout(() => setStep('analyze'), 500)
    const executeTimer = window.setTimeout(() => setStep('execute'), 1100)

    return () => {
      window.clearTimeout(analyzeTimer)
      window.clearTimeout(executeTimer)
    }
  }

  const stopProcessing = () => {
    setIsProcessing(false)
    setStep('done')
    window.setTimeout(() => setStep('idle'), 1400)
  }

  const handleAnalyzeUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (!files.length) return

    setUploadedFiles((current) =>
      [...files.map((file) => file.name), ...current].slice(0, 6)
    )
    triggerAction('analyze')
    event.target.value = ''
  }

  const handleSend = async () => {
    if (isProcessing) return

    const trimmedMessage = message.trim()
    if (!trimmedMessage) return

    const nextId = Date.now()
    setMessages((current) => [
      ...current,
      {
        id: nextId,
        role: 'user',
        text: trimmedMessage,
        meta: 'Queued now',
      },
    ])
    setMessage('')
    const stopTimers = startProcessing()

    try {
      const response = await fetch(RAG_CHAT_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: trimmedMessage }),
      })

      if (!response.ok) {
        throw new Error(`RAG request failed with status ${response.status}`)
      }

      const payload = (await response.json()) as { answer?: string }
      const answer =
        typeof payload.answer === 'string' && payload.answer.trim().length > 0
          ? payload.answer.trim()
          : 'I could not generate a response yet. Please try again.'

      setMessages((current) => [
        ...current,
        {
          id: nextId + 1,
          role: 'assistant',
          title: 'AI2 Assistant',
          text: answer,
          meta: 'Response from financial RAG service',
        },
      ])
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown connection issue'
      setMessages((current) => [
        ...current,
        {
          id: nextId + 1,
          role: 'assistant',
          title: 'AI2 Assistant',
          text:
            'I could not reach the RAG service. Please make sure the backend is running on port 8000 and try again.',
          meta: `Error: ${errorMessage}`,
        },
      ])
    } finally {
      stopTimers()
      stopProcessing()
    }
  }

  return (
    <main className="ai-chat-page">
      <header className="ai-chat-topbar">
        <Link to="/home" className="ai-chat-brand">
          <img src={logoAIsquared} alt="AI squared" />
          <div>
            <p>AI² Assistant</p>
            <span>Internal AI Assistant</span>
          </div>
        </Link>

        <div className="ai-chat-status">
          <span>Document-aware</span>
          <span>Memory active</span>
          <span>Citations on</span>
        </div>

        <div className="ai-chat-search">
          <input placeholder="Search documents, chats, or vendors..." />
        </div>
      </header>

      <section className="ai-chat-shell">
        <aside className="ai-chat-sidebar">
          <div className="ai-sidebar-card ai-sidebar-profile">
            <p className="ai-eyebrow">Session</p>
            <h2>Financial Copilot Ready</h2>
            <span>
              Ask about vouchers, invoices, exceptions, OCR output, or policy
              checks.
            </span>
          </div>

          <nav className="ai-sidebar-nav">
            <button type="button" className="active">
              Live Chat
            </button>
            <button type="button">Linked Sources</button>
            <button type="button">Prompt Policies</button>
            <button type="button">Saved Threads</button>
          </nav>

          <div className="ai-sidebar-card">
            <p className="ai-eyebrow">Assistant Mode</p>
            <div className="ai-mode-row">
              <span>Safe mode</span>
              <strong>On</strong>
            </div>
            <div className="ai-mode-row">
              <span>Source linking</span>
              <strong>Enabled</strong>
            </div>
            <div className="ai-mode-row">
              <span>Memory window</span>
              <strong>Session</strong>
            </div>
          </div>
        </aside>

        <section className="ai-chat-main">
          <div className="ai-chat-panel ai-conversation-panel">
            <div className="ai-panel-header">
              <div>
                <p className="ai-eyebrow">Chat Interface</p>
                <h3>Ask the assistant naturally</h3>
              </div>
              <div className="ai-panel-badge">AI + User conversation</div>
            </div>

            <div className="ai-suggestion-row">
              <button
                type="button"
                onClick={() =>
                  setMessage('Summarize the latest mismatch record for me.')
                }
              >
                Summarize mismatch
              </button>
              <button
                type="button"
                onClick={() =>
                  setMessage('Find all vouchers for Easy Services, Inc.')
                }
              >
                Find vendor vouchers
              </button>
              <button
                type="button"
                onClick={() =>
                  setMessage('Explain the OCR amount and reference values.')
                }
              >
                Explain extracted values
              </button>
            </div>

            <div className="ai-message-list">
              {messages.length === 0 && !isProcessing ? (
                <div className="ai-chat-empty">
                  <p className="ai-chat-empty-title">No conversation yet</p>
                  <p className="ai-chat-empty-copy">
                    Start by asking about vouchers, invoices, OCR output, mismatch
                    checks, or source-linked answers.
                  </p>
                </div>
              ) : null}

              {messages.map((item) => (
                <article
                  key={item.id}
                  className={`ai-bubble ${item.role === 'user' ? 'user' : 'assistant'}`}
                >
                  {item.title ? (
                    <span className="ai-bubble-title">{item.title}</span>
                  ) : null}
                  <p>{item.text}</p>
                  {item.meta ? (
                    <span className="ai-bubble-meta">{item.meta}</span>
                  ) : null}
                </article>
              ))}

              {isProcessing ? (
                <article className="ai-bubble assistant ai-bubble-loading">
                  <span className="ai-bubble-title">AI² Assistant</span>
                  <p>I am reviewing your documents and preparing a source-linked reply.</p>
                  <div className="ai-typing-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                </article>
              ) : null}
            </div>

            <div className="ai-composer">
              <textarea
                placeholder="Ask about mismatches, OCR results, payment vouchers, approvals, or policy checks..."
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    handleSend()
                  }
                }}
              />

              <div className="ai-composer-footer">
                <div className="ai-action-status">
                  <div
                    className={
                      step === 'optimize' || step === 'done' ? 'active' : ''
                    }
                  >
                    <span>Optimize</span>
                    {step === 'done' ? (
                      <span className="ai-check">✓</span>
                    ) : (
                      <span className={step === 'optimize' ? 'ai-spinner' : 'ai-dot'} />
                    )}
                  </div>
                  <div
                    className={
                      step === 'analyze' || step === 'done' ? 'active' : ''
                    }
                  >
                    <span>Analyze</span>
                    {step === 'done' ? (
                      <span className="ai-check">✓</span>
                    ) : (
                      <span className={step === 'analyze' ? 'ai-spinner' : 'ai-dot'} />
                    )}
                  </div>
                  <div
                    className={
                      step === 'execute' || step === 'done' ? 'active' : ''
                    }
                  >
                    <span>Execute</span>
                    {step === 'done' ? (
                      <span className="ai-check">✓</span>
                    ) : (
                      <span className={step === 'execute' ? 'ai-spinner' : 'ai-dot'} />
                    )}
                  </div>
                </div>

                <div className="ai-composer-actions">
                  <div
                    className={`ai-process-indicator ${
                      isProcessing || step === 'done' ? 'active' : ''
                    }`}
                    aria-live="polite"
                  >
                    {step === 'done' ? (
                      <span className="ai-check ai-process-check">✓</span>
                    ) : isProcessing ? (
                      <span className="ai-process-spinner" />
                    ) : (
                      <span className="ai-process-dot" />
                    )}
                  </div>
                  <button
                    type="button"
                    className={`ai-upload-icon-button ${activeAction === 'analyze' ? 'active' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Upload files"
                    title="Upload files"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="ai-upload-icon"
                    >
                      <path
                        d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"
                        fill="currentColor"
                        opacity="0.24"
                      />
                      <path
                        d="M5.5 5h3.293a2 2 0 0 1 1.414.586L11.621 7H18.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5Zm0 1.5A1 1 0 0 0 4.5 7.5v9a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-7.19l-1.707-1.707a.5.5 0 0 0-.353-.146Z"
                        fill="currentColor"
                      />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className={`primary ${activeAction === 'execute' ? 'active' : ''}`}
                    onClick={() => {
                      triggerAction('execute')
                      handleSend()
                    }}
                  >
                    Send to AI
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <aside className="ai-chat-context">
          <div className="ai-chat-panel">
            <div className="ai-panel-header compact">
              <div>
                <p className="ai-eyebrow">Chat History</p>
                <h3>Recent threads</h3>
              </div>
            </div>
            <div className="ai-history-list">
              <div className="ai-side-empty">
                <p className="ai-side-empty-title">No recent threads</p>
                <p className="ai-side-empty-copy">
                  Your conversations will appear here after you start chatting
                  with the assistant.
                </p>
              </div>
            </div>
          </div>

          <div className="ai-chat-panel">
            <div className="ai-panel-header compact">
              <div>
                <p className="ai-eyebrow">Linked Context</p>
                <h3>Source trail</h3>
              </div>
            </div>
            <div className="ai-source-list">
              {uploadedFiles.length === 0 ? (
                <div className="ai-side-empty">
                  <p className="ai-side-empty-title">No linked sources yet</p>
                  <p className="ai-side-empty-copy">
                    Source cards will show up here once you upload files or the
                    assistant responds with document-backed answers.
                  </p>
                </div>
              ) : (
                uploadedFiles.map((fileName, index) => (
                  <div key={`${fileName}-${index}`} className="ai-source-card">
                    <span className="ai-source-index">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <strong>{fileName}</strong>
                      <p>Uploaded and ready for analysis.</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        <input
          ref={fileInputRef}
          className="ai-hidden-file-input"
          type="file"
          multiple
          onChange={handleAnalyzeUpload}
        />
      </section>
    </main>
  )
}

export default ChatInterface

