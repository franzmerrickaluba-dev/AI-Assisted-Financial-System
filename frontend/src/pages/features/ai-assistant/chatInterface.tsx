import { useEffect, useRef, useState, type ChangeEvent } from 'react'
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

type ChatThread = {
  id: number
  title: string
  createdAt: number
  messages: ChatMessage[]
  uploadedFiles: string[]
}

type SearchDocumentRow = {
  id: number
  filename: string
  folder?: string
  created_at?: string
  document_type?: string
  vendor?: string
  document_date?: string
  amount?: string
  reference?: string
}

type PromptPolicy = {
  id: number
  policy_key: string
  label: string
  enabled: boolean
}

function ChatInterface() {
  const RAG_CHAT_ENDPOINT = 'http://localhost:8000/api/rag/chat'
  const DOCUMENT_SEARCH_ENDPOINT = 'http://localhost:8000/document-search'
  const CHAT_THREADS_ENDPOINT = 'http://localhost:8000/chat-threads'
  const CHAT_THREADS_UPSERT_ENDPOINT = 'http://localhost:8000/chat-threads/upsert'
  const PROMPT_POLICIES_ENDPOINT = 'http://localhost:8000/prompt-policies'
  const PROMPT_POLICIES_TOGGLE_ENDPOINT = 'http://localhost:8000/prompt-policies/toggle'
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
  const [savedThreads, setSavedThreads] = useState<ChatThread[]>([])
  const [activeThreadId, setActiveThreadId] = useState<number | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchDocumentRow[]>([])
  const [isSearchingDocuments, setIsSearchingDocuments] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [showSearchResults, setShowSearchResults] = useState(false)
  const [promptPoliciesEnabled, setPromptPoliciesEnabled] = useState(true)
  const [isPromptPolicyUpdating, setIsPromptPolicyUpdating] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const messageIdRef = useRef(Date.now() * 1000)

  const allocateMessageId = () => {
    messageIdRef.current += 1
    return messageIdRef.current
  }

  useEffect(() => {
    const loadThreads = async () => {
      try {
        const response = await fetch(`${CHAT_THREADS_ENDPOINT}?limit=20`)
        if (!response.ok) return
        const payload = (await response.json()) as {
          threads?: Array<{
            id: number
            title?: string
            created_at?: string
            messages?: ChatMessage[]
            uploaded_files?: string[]
          }>
        }
        const normalized = (payload.threads || []).map((thread) => ({
          id: thread.id,
          title: thread.title || `Thread ${thread.id}`,
          createdAt: thread.created_at ? new Date(thread.created_at).getTime() : Date.now(),
          messages: Array.isArray(thread.messages) ? thread.messages : [],
          uploadedFiles: Array.isArray(thread.uploaded_files) ? thread.uploaded_files : [],
        }))
        setSavedThreads(normalized)
      } catch {
        // Keep page usable in offline/demo mode.
      }
    }
    loadThreads()
  }, [])

  useEffect(() => {
    const loadPromptPolicies = async () => {
      try {
        const response = await fetch(PROMPT_POLICIES_ENDPOINT)
        if (!response.ok) return
        const payload = (await response.json()) as { policies?: PromptPolicy[] }
        const defaultPolicy = (payload.policies || []).find(
          (item) => item.policy_key === 'default_guardrails'
        )
        if (defaultPolicy) {
          setPromptPoliciesEnabled(Boolean(defaultPolicy.enabled))
        }
      } catch {
        // Keep UI usable when backend prompt-policy endpoint is unavailable.
      }
    }
    loadPromptPolicies()
  }, [])

  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (!trimmed) {
      setSearchResults([])
      setIsSearchingDocuments(false)
      setSearchError(null)
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setIsSearchingDocuments(true)
      setSearchError(null)
      try {
        const response = await fetch(
          `${DOCUMENT_SEARCH_ENDPOINT}?query=${encodeURIComponent(trimmed)}&limit=12`,
          { signal: controller.signal }
        )
        if (!response.ok) {
          throw new Error(`Search request failed with status ${response.status}`)
        }
        const payload = (await response.json()) as { rows?: SearchDocumentRow[] }
        setSearchResults(Array.isArray(payload.rows) ? payload.rows : [])
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        setSearchError('Unable to search documents right now.')
        setSearchResults([])
      } finally {
        setIsSearchingDocuments(false)
      }
    }, 280)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [searchQuery])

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

  const buildThreadTitle = (threadMessages: ChatMessage[]) => {
    const firstUserMessage = threadMessages.find((item) => item.role === 'user')?.text ?? ''
    const trimmed = firstUserMessage.trim()
    if (trimmed.length > 0) {
      return trimmed.length > 44 ? `${trimmed.slice(0, 44)}...` : trimmed
    }
    return `Thread ${new Date().toLocaleTimeString()}`
  }

  const persistCurrentThread = async () => {
    if (messages.length === 0 && uploadedFiles.length === 0) return null
    const title = buildThreadTitle(messages)
    const nextId = activeThreadId ?? Date.now()
    const payload = {
      id: activeThreadId ?? undefined,
      title,
      messages: messages.map((item) => ({
        role: item.role,
        title: item.title,
        text: item.text,
        meta: item.meta,
      })),
      uploaded_files: uploadedFiles,
    }

    try {
      const response = await fetch(CHAT_THREADS_UPSERT_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        throw new Error(`Thread save failed with status ${response.status}`)
      }
      const data = (await response.json()) as {
        thread?: {
          id: number
          title?: string
          created_at?: string
          messages?: ChatMessage[]
          uploaded_files?: string[]
        }
      }
      const dbThread = data.thread
      if (!dbThread) {
        throw new Error('Missing thread payload from server')
      }

      const normalized: ChatThread = {
        id: dbThread.id,
        title: dbThread.title || title,
        createdAt: dbThread.created_at
          ? new Date(dbThread.created_at).getTime()
          : Date.now(),
        messages: Array.isArray(dbThread.messages) ? dbThread.messages : [...messages],
        uploadedFiles: Array.isArray(dbThread.uploaded_files)
          ? dbThread.uploaded_files
          : [...uploadedFiles],
      }

      setSavedThreads((current) => {
        const withoutCurrent = current.filter((thread) => thread.id !== normalized.id)
        return [normalized, ...withoutCurrent].slice(0, 20)
      })
      setActiveThreadId(normalized.id)
      return normalized.id
    } catch {
      const fallbackThread: ChatThread = {
        id: nextId,
        title,
        createdAt: Date.now(),
        messages: [...messages],
        uploadedFiles: [...uploadedFiles],
      }
      setSavedThreads((current) => {
        const withoutCurrent = current.filter((thread) => thread.id !== fallbackThread.id)
        return [fallbackThread, ...withoutCurrent].slice(0, 20)
      })
      setActiveThreadId(nextId)
      return nextId
    }
  }

  const handleNewChat = async () => {
    await persistCurrentThread()
    setMessages([])
    setUploadedFiles([])
    setMessage('')
    setActiveThreadId(null)
  }

  const openThread = (thread: ChatThread) => {
    setActiveThreadId(thread.id)
    setMessages(thread.messages)
    setUploadedFiles(thread.uploadedFiles)
    setMessage('')
  }

  const handlePromptPolicyToggle = async () => {
    if (isPromptPolicyUpdating) return
    const nextEnabled = !promptPoliciesEnabled
    setPromptPoliciesEnabled(nextEnabled)
    setIsPromptPolicyUpdating(true)
    try {
      const response = await fetch(PROMPT_POLICIES_TOGGLE_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          policy_key: 'default_guardrails',
          enabled: nextEnabled,
        }),
      })
      if (!response.ok) {
        throw new Error(`Toggle request failed with status ${response.status}`)
      }
    } catch {
      setPromptPoliciesEnabled(!nextEnabled)
      setMessages((current) => [
        ...current,
        {
          id: allocateMessageId(),
          role: 'assistant',
          title: 'AI2 Assistant',
          text: 'I could not update Prompt Policies right now. Please try again.',
          meta: 'Policy update failed',
        },
      ])
    } finally {
      setIsPromptPolicyUpdating(false)
    }
  }

  const handleSend = async () => {
    if (isProcessing) return

    const trimmedMessage = message.trim()
    if (!trimmedMessage) return

    const userMessageId = allocateMessageId()
    setMessages((current) => [
      ...current,
      {
        id: userMessageId,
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

      const payload = (await response.json()) as { answer?: string; blocked?: boolean }
      const answer =
        typeof payload.answer === 'string' && payload.answer.trim().length > 0
          ? payload.answer.trim()
          : 'I could not generate a response yet. Please try again.'

      setMessages((current) => [
        ...current,
        {
          id: allocateMessageId(),
          role: 'assistant',
          title: 'AI2 Assistant',
          text: answer,
          meta: payload.blocked
            ? 'Blocked by prompt policies'
            : 'Response from financial RAG service',
        },
      ])
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown connection issue'
      setMessages((current) => [
        ...current,
        {
          id: allocateMessageId(),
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

  const formatSearchTimestamp = (value?: string) => {
    if (!value) return 'Date unavailable'
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return 'Date unavailable'
    return parsed.toLocaleString()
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
          <input
            value={searchQuery}
            onChange={(event) => {
              const nextValue = event.target.value
              setSearchQuery(nextValue)
              setShowSearchResults(nextValue.trim().length > 0)
            }}
            onFocus={() => {
              if (searchQuery.trim().length > 0) {
                setShowSearchResults(true)
              }
            }}
            onBlur={() => {
              window.setTimeout(() => setShowSearchResults(false), 120)
            }}
            placeholder="Search by file, PV/CV reference, vendor, amount, or date..."
          />
          {showSearchResults && searchQuery.trim().length > 0 ? (
            <div className="ai-search-results" role="listbox" aria-label="Document search results">
              {isSearchingDocuments ? (
                <p className="ai-search-state">Searching documents...</p>
              ) : searchError ? (
                <p className="ai-search-state error">{searchError}</p>
              ) : searchResults.length === 0 ? (
                <p className="ai-search-state">No matching documents found.</p>
              ) : (
                searchResults.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    className="ai-search-result-item"
                    onClick={() => {
                      setMessage(
                        `Find the document "${row.filename}" and summarize extracted fields, especially reference, vendor, amount, and date.`
                      )
                      setShowSearchResults(false)
                    }}
                  >
                    <strong>{row.filename}</strong>
                    <span>
                      {(row.document_type && row.document_type !== 'Not found'
                        ? row.document_type
                        : row.folder || 'Other Documents')}
                      {' | '}
                      {row.reference && row.reference !== 'Not found'
                        ? row.reference
                        : 'Reference unavailable'}
                    </span>
                    <span>
                      {row.vendor && row.vendor !== 'Not found' ? row.vendor : 'Vendor unavailable'}
                      {' | '}
                      {row.amount && row.amount !== 'Not found' ? row.amount : 'Amount unavailable'}
                    </span>
                    <span className="ai-search-result-date">
                      {formatSearchTimestamp(row.created_at)}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : null}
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
              <span>Prompt policies</span>
              <button
                type="button"
                className={`ai-mode-toggle ${promptPoliciesEnabled ? 'active' : ''}`}
                onClick={handlePromptPolicyToggle}
                disabled={isPromptPolicyUpdating}
              >
                {isPromptPolicyUpdating
                  ? 'Saving...'
                  : promptPoliciesEnabled
                  ? 'Enabled'
                  : 'Disabled'}
              </button>
            </div>
            <div className="ai-mode-row">
              <span>Memory window</span>
              <strong>Session</strong>
            </div>
          </div>

          <button type="button" className="ai-new-chat-button" onClick={handleNewChat}>
            New Chat
          </button>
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
              {savedThreads.length === 0 ? (
                <div className="ai-side-empty">
                  <p className="ai-side-empty-title">No recent threads</p>
                  <p className="ai-side-empty-copy">
                    Your conversations will appear here after you start chatting
                    with the assistant.
                  </p>
                </div>
              ) : (
                savedThreads.map((thread) => (
                  <button
                    key={thread.id}
                    type="button"
                    className={`ai-history-item ${activeThreadId === thread.id ? 'active' : ''}`}
                    onClick={() => openThread(thread)}
                  >
                    <strong>{thread.title}</strong>
                    <span>{new Date(thread.createdAt).toLocaleString()}</span>
                  </button>
                ))
              )}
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

