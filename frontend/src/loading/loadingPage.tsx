import { useEffect, useRef, useState } from 'react'
import './loadingPage.css'

type LoadingPageProps = {
  durationMs?: number
  completionDelayMs?: number
  onComplete?: () => void
}

function LoadingPage({
  durationMs = 600,
  completionDelayMs = 200,
  onComplete,
}: LoadingPageProps) {
  const [progress, setProgress] = useState(0)
  const hasCompleted = useRef(false)

  useEffect(() => {
    const totalDurationMs = durationMs
    const tickMs = 50
    const step = 100 / (totalDurationMs / tickMs)
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        const next = Math.min(100, prev + step)
        if (next >= 100) {
          window.clearInterval(interval)
        }
        return next
      })
    }, tickMs)

    return () => window.clearInterval(interval)
  }, [durationMs])

  useEffect(() => {
    if (!hasCompleted.current && progress >= 100) {
      hasCompleted.current = true
      const timeout = window.setTimeout(() => {
        onComplete?.()
      }, completionDelayMs)
      return () => window.clearTimeout(timeout)
    }
    return undefined
  }, [onComplete, progress])

  return (
    <main className="loading">
      <div className="loading-glow loading-glow-top" aria-hidden="true"></div>
      <div className="loading-glow loading-glow-bottom" aria-hidden="true"></div>

      <section className="loading-content">
        <div className="loading-illustration">
          <svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg">
            <g
              className="car-body"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="3"
            >
              <path d="M40 85h90c5 0 8-3 8-8v-15l-15-18H75L60 62v15c0 5 3 8 8 8"></path>
              <circle cx="65" cy="85" fill="currentColor" r="8"></circle>
              <circle cx="115" cy="85" fill="currentColor" r="8"></circle>
              <line strokeWidth="2" x1="128" x2="132" y1="62" y2="62"></line>
            </g>
            <path
              className="energy-flow"
              d="M145 45 Q135 55 130 60"
              fill="none"
              strokeWidth="3"
            ></path>
            <g className="fuel-can">
              <rect height="35" rx="3" width="28" x="150" y="55"></rect>
              <path d="M150 60 L140 45 L145 40 L155 55"></path>
              <rect height="4" rx="1" width="12" x="158" y="50"></rect>
              <path d="M168 55 V52 H175 V55" fill="none" strokeWidth="1.5"></path>
            </g>
          </svg>
        </div>

        <div className="loading-text">
          <h1>KPEC</h1>
          <p>Initializing workspace...</p>
        </div>

        <div className="loading-card">
          <div className="loading-card-icon">Bolt</div>
          <div>
            <p className="loading-card-title">Pro Tip</p>
            <p className="loading-card-body">
              Use projects to organize your engineering data and track KPEC
              metrics in real-time.
            </p>
          </div>
        </div>

        <section className="loading-progress">
          {(() => {
            const radius = 52
            const circumference = 2 * Math.PI * radius
            const offset = circumference - (progress / 100) * circumference
            return (
              <div className="loading-circle" role="img" aria-label="Loading">
                <svg viewBox="0 0 140 140">
                  <circle className="loading-track" cx="70" cy="70" r={radius} />
                  <circle
                    className="loading-indicator"
                    cx="70"
                    cy="70"
                    r={radius}
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={offset}
                  />
                </svg>
                <div className="loading-circle-label">
                  <span>System Ready</span>
                  <strong>{Math.round(progress)}%</strong>
                </div>
              </div>
            )
          })()}
        </section>
      </section>
    </main>
  )
}

export default LoadingPage
