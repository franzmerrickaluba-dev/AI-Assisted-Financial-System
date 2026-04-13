import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import logoAIsquared from '../assets/AI_assisted_Logo.png'
import './loginPage.css'
import './registrationPage.css'

type AuthMode = 'login' | 'register'

const SWITCH_DURATION_MS = 760
const CONTENT_SWAP_AT_MS = 620
const CONTENT_FADE_MS = 120

function LoginPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const timerRefs = useRef<number[]>([])

  const modeFromRoute: AuthMode =
    location.pathname === '/register' ? 'register' : 'login'

  const [activeMode, setActiveMode] = useState<AuthMode>(modeFromRoute)
  const [isSwitching, setIsSwitching] = useState(false)
  const [switchTarget, setSwitchTarget] = useState<AuthMode | null>(null)
  const [isContentSwapping, setIsContentSwapping] = useState(false)

  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [registerName, setRegisterName] = useState('')
  const [registerEmail, setRegisterEmail] = useState('')
  const [registerPassword, setRegisterPassword] = useState('')

  useEffect(() => {
    if (!isSwitching && activeMode !== modeFromRoute) {
      setActiveMode(modeFromRoute)
    }
  }, [modeFromRoute, activeMode, isSwitching])

  useEffect(() => {
    return () => {
      timerRefs.current.forEach((timer) => window.clearTimeout(timer))
      timerRefs.current = []
    }
  }, [])

  useEffect(() => {
    if (activeMode === 'login') {
      setLoginEmail('')
      setLoginPassword('')
      return
    }
    setRegisterName('')
    setRegisterEmail('')
    setRegisterPassword('')
  }, [activeMode])

  const loginProgress = useMemo(() => {
    const filled = [loginEmail, loginPassword].filter(
      (value) => value.trim().length > 0
    ).length
    return (filled / 2) * 100
  }, [loginEmail, loginPassword])

  const registerProgress = useMemo(() => {
    const filled = [registerName, registerEmail, registerPassword].filter(
      (value) => value.trim().length > 0
    ).length
    return (filled / 3) * 100
  }, [registerName, registerEmail, registerPassword])

  const startSwitch = (target: AuthMode) => {
    if (isSwitching || target === activeMode) return
    timerRefs.current.forEach((timer) => window.clearTimeout(timer))
    timerRefs.current = []

    setIsSwitching(true)
    setSwitchTarget(target)

    const startFadeOutAt = Math.max(0, CONTENT_SWAP_AT_MS - CONTENT_FADE_MS / 2)
    const endFadeOutAt = CONTENT_SWAP_AT_MS + CONTENT_FADE_MS / 2

    const fadeOutTimer = window.setTimeout(() => {
      setIsContentSwapping(true)
    }, startFadeOutAt)

    const swapTimer = window.setTimeout(() => {
      setActiveMode(target)
    }, CONTENT_SWAP_AT_MS)

    const fadeInTimer = window.setTimeout(() => {
      setIsContentSwapping(false)
    }, endFadeOutAt)

    const finishTimer = window.setTimeout(() => {
      navigate(target === 'register' ? '/register' : '/login')
      setIsSwitching(false)
      setSwitchTarget(null)
      setIsContentSwapping(false)
    }, SWITCH_DURATION_MS)

    timerRefs.current.push(fadeOutTimer, swapTimer, fadeInTimer, finishTimer)
  }

  const containerClass = [
    'auth-merge',
    activeMode === 'login' ? 'auth-mode-login' : 'auth-mode-register',
    isSwitching ? 'auth-switching' : '',
    isContentSwapping ? 'auth-content-swapping' : '',
    switchTarget === 'register' ? 'auth-to-register' : '',
    switchTarget === 'login' ? 'auth-to-login' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <main className={containerClass}>
      <header className="auth-brand">
        <div className="auth-brand-icon">
          <img src={logoAIsquared} alt="AI-assisted logo" />
        </div>
        <div className="auth-brand-copy">
          <h1>AI-ASSISTED FINANCIAL</h1>
          <p>DOCUMENT PROCESSING SYSTEM</p>
        </div>
      </header>

      <section className="auth-card">
        <article className="auth-form-panel">
          {activeMode === 'login' ? (
            <>
              <h2 className="auth-title">SIGN IN</h2>
              <button className="auth-google" type="button">
                Sign In with Google
              </button>
              <div className="auth-divider">OR</div>
              <input
                type="email"
                placeholder="email@example.com"
                autoComplete="off"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
              />
              <input
                type="password"
                placeholder="*******"
                autoComplete="new-password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
              />
              <button className="auth-link" type="button">
                Forget your Password?
              </button>
              <button className="auth-primary" type="button">
                LOG IN
              </button>
              <div className="auth-progress">
                <span style={{ width: `${loginProgress}%` }}></span>
              </div>
            </>
          ) : (
            <>
              <h2 className="auth-title">REGISTER</h2>
              <input
                type="text"
                placeholder="Fullname"
                autoComplete="off"
                value={registerName}
                onChange={(event) => setRegisterName(event.target.value)}
              />
              <input
                type="email"
                placeholder="Email"
                autoComplete="off"
                value={registerEmail}
                onChange={(event) => setRegisterEmail(event.target.value)}
              />
              <input
                type="password"
                placeholder="Password"
                autoComplete="new-password"
                value={registerPassword}
                onChange={(event) => setRegisterPassword(event.target.value)}
              />
              <button className="auth-primary" type="button">
                CREATE ACCOUNT
              </button>
              <div className="auth-progress">
                <span style={{ width: `${registerProgress}%` }}></span>
              </div>
            </>
          )}
        </article>

        <aside className="auth-curve-panel">
          <h3>
            {activeMode === 'login'
              ? 'Your Journey Begins Here!'
              : 'Continue Your Journey'}
          </h3>
          <p>
            {activeMode === 'login'
              ? 'Streamlining financial workflows with intelligent automation, accuracy, and speed.'
              : 'Set up your account and unlock intelligent financial tools.'}
          </p>
          <button
            className="auth-switch-btn"
            type="button"
            onClick={() =>
              startSwitch(activeMode === 'login' ? 'register' : 'login')
            }
            disabled={isSwitching}
          >
            {activeMode === 'login' ? 'REGISTER' : 'LOG IN'}
          </button>
        </aside>
      </section>
    </main>
  )
}

export default LoginPage
