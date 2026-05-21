import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import logoAIsquared from '../assets/AI_assisted_Logo.png'
import {
  type AssignableRole,
  authenticateWithPassword,
  findAccountByEmail,
  registerAccount,
  resolveRoleFromIdentity,
  setAuthSession,
} from './rbac'
import './loginPage.css'
import './registrationPage.css'

type AuthMode = 'login' | 'register'
type NoticeTone = 'info' | 'error' | 'success'
type GoogleIntent = 'login' | 'register'
type RegisterRoleChoice =
  | 'ceo'
  | 'vice_president'
  | 'operation_officer'
  | 'logistic_officer'
  | 'accounting_supervisor'
  | 'accounting_staff'
  | 'it_head'
  | 'it_senior'
  | 'it_junior'
  | 'purchasing_officer'
  | 'operation_staff'
  | 'logistic_staff'
  | 'security_staff'
  | 'utility_personnel'
  | 'caretaker'

type RoleOption = {
  value: RegisterRoleChoice
  label: string
  group: string
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    value: 'it_head',
    label: 'IT Head',
    group: 'Super Admin',
  },
  {
    value: 'ceo',
    label: 'Chief Executive Officer',
    group: 'Rare Admin',
  },
  {
    value: 'vice_president',
    label: 'Vice President',
    group: 'Admin',
  },
  {
    value: 'accounting_supervisor',
    label: 'Accounting Supervisor',
    group: 'Super Employees',
  },
  {
    value: 'operation_officer',
    label: 'Operation Officer',
    group: 'Super Employees',
  },
  {
    value: 'logistic_officer',
    label: 'Logistic Officer',
    group: 'Super Employees',
  },
  {
    value: 'purchasing_officer',
    label: 'Purchasing Officer',
    group: 'Super Employees',
  },
  {
    value: 'it_senior',
    label: 'IT Senior',
    group: 'Rare Employees',
  },
  {
    value: 'operation_staff',
    label: 'Operation Staff',
    group: 'Employees',
  },
  {
    value: 'security_staff',
    label: 'Security Staff',
    group: 'Employees',
  },
  {
    value: 'logistic_staff',
    label: 'Logistic Staff',
    group: 'Employees',
  },
  {
    value: 'caretaker',
    label: 'Caretaker',
    group: 'Employees',
  },
  {
    value: 'utility_personnel',
    label: 'Utility Personnel',
    group: 'Employees',
  },
  {
    value: 'it_junior',
    label: 'IT Junior',
    group: 'Employees',
  },
  {
    value: 'accounting_staff',
    label: 'Accounting Staff',
    group: 'Employees',
  },
]

const SINGLE_ROLE_ONLY = new Set<RegisterRoleChoice>(['ceo', 'vice_president'])

const SWITCH_DURATION_MS = 760
const CONTENT_SWAP_AT_MS = 620
const CONTENT_FADE_MS = 120
const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

declare global {
  interface Window {
    google?: any
  }
}

let googleScriptPromise: Promise<void> | null = null

function loadGoogleScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window unavailable'))
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (googleScriptPromise) return googleScriptPromise

  googleScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GOOGLE_SCRIPT_SRC}"]`) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Failed to load Google script')), {
        once: true,
      })
      return
    }

    const script = document.createElement('script')
    script.src = GOOGLE_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Failed to load Google script'))
    document.head.appendChild(script)
  })

  return googleScriptPromise
}

function getFieldProgressStyle(isFilled: boolean): CSSProperties {
  return {
    '--field-progress': isFilled ? '100%' : '0%',
  } as CSSProperties
}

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
  const [registerRoles, setRegisterRoles] = useState<RegisterRoleChoice[]>(['operation_staff'])
  const [isRolePickerOpen, setIsRolePickerOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeTone, setNoticeTone] = useState<NoticeTone>('info')
  const [pendingRegisterEmail, setPendingRegisterEmail] = useState('')
  const [pendingRegisterName, setPendingRegisterName] = useState('')
  const [pendingRegisterRoles, setPendingRegisterRoles] = useState<RegisterRoleChoice[] | null>(null)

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
    setRegisterRoles(['operation_staff'])
    setIsRolePickerOpen(false)
  }, [activeMode])

  useEffect(() => {
    if (activeMode === 'register' && pendingRegisterEmail) {
      setRegisterEmail(pendingRegisterEmail)
      setPendingRegisterEmail('')
    }
  }, [activeMode, pendingRegisterEmail])

  useEffect(() => {
    if (activeMode === 'register' && pendingRegisterName) {
      setRegisterName((current) => current || pendingRegisterName)
      setPendingRegisterName('')
    }
  }, [activeMode, pendingRegisterName])

  useEffect(() => {
    if (activeMode === 'register' && pendingRegisterRoles) {
      setRegisterRoles(pendingRegisterRoles)
      setPendingRegisterRoles(null)
    }
  }, [activeMode, pendingRegisterRoles])

  const loginProgress = useMemo(() => {
    const filled = [loginEmail, loginPassword].filter(
      (value) => value.trim().length > 0
    ).length
    return (filled / 2) * 100
  }, [loginEmail, loginPassword])

  const registerProgress = useMemo(() => {
    const filled = [registerName, registerEmail, registerPassword, registerRoles.length > 0 ? 'ok' : ''].filter(
      (value) => value.trim().length > 0
    ).length
    return (filled / 4) * 100
  }, [registerName, registerEmail, registerPassword, registerRoles])

  const groupedRoleOptions = useMemo(() => {
    return ROLE_OPTIONS.reduce<Record<string, RoleOption[]>>((acc, item) => {
      if (!acc[item.group]) acc[item.group] = []
      acc[item.group].push(item)
      return acc
    }, {})
  }, [])

  const selectedRoleLabels = useMemo(() => {
    if (registerRoles.length === 0) return 'Select role(s)'
    const labels = registerRoles
      .map((role) => ROLE_OPTIONS.find((item) => item.value === role)?.label ?? role)
    return labels.join(', ')
  }, [registerRoles])

  const primaryRegisterRoleLabel = useMemo(() => {
    const firstRole = registerRoles[0]
    if (!firstRole) return 'Operation Staff'
    return ROLE_OPTIONS.find((item) => item.value === firstRole)?.label ?? 'Operation Staff'
  }, [registerRoles])

  const registerRoleLabels = useMemo(() => {
    if (registerRoles.length === 0) return []
    return registerRoles.map(
      (role) => ROLE_OPTIONS.find((item) => item.value === role)?.label ?? role
    )
  }, [registerRoles])

  const setNoticeMessage = (message: string, tone: NoticeTone) => {
    setNotice(message)
    setNoticeTone(tone)
  }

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

  const handleLogin = async () => {
    if (!loginEmail.trim() || !loginPassword.trim()) return
    const account = await authenticateWithPassword(loginEmail, loginPassword)
    if (!account) {
      setNoticeMessage('Invalid email or password.', 'error')
      return
    }
    setAuthSession(
      account.id!,
      account.email,
      account.role,
      account.name,
      account.jobTitle,
      account.profileImageData || null
    )
    setNoticeMessage('Login successful.', 'success')
    navigate('/home')
  }

  const toggleRegisterRole = (role: RegisterRoleChoice) => {
    setRegisterRoles((current) => {
      const hasRole = current.includes(role)

      if (SINGLE_ROLE_ONLY.has(role)) {
        return hasRole ? [] : [role]
      }

      const withoutSingles = current.filter((item) => !SINGLE_ROLE_ONLY.has(item))
      if (hasRole) {
        return withoutSingles.filter((item) => item !== role)
      }
      return [...withoutSingles, role]
    })
  }

  const handleRegister = async () => {
    if (!registerName.trim() || !registerEmail.trim() || !registerPassword.trim()) return
    if (registerRoles.length === 0) {
      setNoticeMessage('Please select at least one role.', 'error')
      return
    }
    const hasAdminRole = registerRoles.some((role) =>
      role === 'ceo' || role === 'vice_president' || role === 'it_head'
    )
    const mappedRole: AssignableRole = hasAdminRole ? 'admin' : 'employee'
    const registration = await registerAccount({
      name: registerName.trim(),
      email: registerEmail.trim(),
      password: registerPassword,
      role: mappedRole,
      jobTitle: primaryRegisterRoleLabel,
      jobTitles: registerRoleLabels,
    })
    if (!registration.ok) {
      setNoticeMessage(registration.reason, 'error')
      return
    }
    setNoticeMessage('Account created. Please log in.', 'success')
    setLoginEmail(registerEmail.trim())
    setLoginPassword('')
    startSwitch('login')
  }

  const processGoogleAccount = async (emailValue: string, nameValue: string, intent: GoogleIntent) => {
    const email = emailValue.trim().toLowerCase()
    if (!email) {
      setNoticeMessage('Google account did not provide a valid email.', 'error')
      return
    }

    if (intent === 'login') {
      const existing = await findAccountByEmail(email)
      if (existing) {
        setAuthSession(
          existing.id!,
          email,
          existing.role,
          existing.name,
          existing.jobTitle,
          existing.profileImageData || null
        )
        setNoticeMessage('Logged in with Google account.', 'success')
        navigate('/home')
        return
      }

      setPendingRegisterEmail(email)
      setPendingRegisterName(nameValue.trim())
      setPendingRegisterRoles(
        resolveRoleFromIdentity(email) === 'admin' ? ['it_head'] : ['operation_staff']
      )
      setNoticeMessage(
        'This Google email is not registered yet. Please register first.',
        'info'
      )
      if (activeMode !== 'register') startSwitch('register')
      return
    }

    const existing = await findAccountByEmail(email)
    if (existing) {
      setNoticeMessage('This email already has an account. Please log in.', 'info')
      if (activeMode !== 'login') startSwitch('login')
      setLoginEmail(email)
      return
    }

    setPendingRegisterEmail(email)
    setPendingRegisterName(nameValue.trim())
    setPendingRegisterRoles(
      resolveRoleFromIdentity(email) === 'admin' ? ['it_head'] : ['operation_staff']
    )
    setNoticeMessage(
      'Google email captured. Please create your password to finish registration.',
      'info'
    )
    if (activeMode !== 'register') startSwitch('register')
  }

  const handleGoogleAuth = async (intent: GoogleIntent) => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
    if (!clientId) {
      setNoticeMessage('Google login is not configured yet (missing VITE_GOOGLE_CLIENT_ID).', 'error')
      return
    }

    try {
      await loadGoogleScript()
      const tokenClient = window.google?.accounts?.oauth2?.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: async (tokenResponse: { access_token?: string; error?: string }) => {
          if (!tokenResponse?.access_token || tokenResponse?.error) {
            setNoticeMessage('Google authentication was cancelled or failed.', 'error')
            return
          }

          try {
            const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
            })
            if (!response.ok) {
              setNoticeMessage('Could not retrieve Google account details.', 'error')
              return
            }
            const profile = (await response.json()) as { email?: string; name?: string }
            await processGoogleAccount(profile.email ?? '', profile.name ?? '', intent)
          } catch {
            setNoticeMessage('Failed to complete Google sign-in.', 'error')
          }
        },
      })

      if (!tokenClient) {
        setNoticeMessage('Google login is unavailable right now.', 'error')
        return
      }

      tokenClient.requestAccessToken({ prompt: 'select_account' })
    } catch {
      setNoticeMessage('Unable to load Google sign-in services.', 'error')
    }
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

      <section 
        className="auth-card"
        style={{
          '--progress': `${activeMode === 'login' ? loginProgress : registerProgress}%`
        } as CSSProperties}
      >
        <article className="auth-form-panel">
          {activeMode === 'login' ? (
            <>
              <h2 className="auth-title">LOG IN</h2>
              <button className="auth-google" type="button" onClick={() => handleGoogleAuth('login')}>
                Log In with Google
              </button>
              <div className="auth-divider">OR</div>
              <div
                className="auth-progress-field"
                style={getFieldProgressStyle(loginEmail.trim().length > 0)}
              >
                <input
                  type="email"
                  placeholder="email@example.com"
                  autoComplete="off"
                  value={loginEmail}
                  onChange={(event) => setLoginEmail(event.target.value)}
                  className="auth-input-field"
                />
              </div>
              <div
                className="auth-progress-field"
                style={getFieldProgressStyle(loginPassword.trim().length > 0)}
              >
                <input
                  type="password"
                  placeholder="*******"
                  autoComplete="new-password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  className="auth-input-field"
                />
              </div>
              <button className="auth-link" type="button">
                Forget your Password?
              </button>
              <button className="auth-primary" type="button" onClick={handleLogin}>
                LOG IN
              </button>
              {notice && <p className={`auth-notice ${noticeTone}`}>{notice}</p>}
            </>
          ) : (
            <>
              <h2 className="auth-title">REGISTER</h2>
              <button className="auth-google" type="button" onClick={() => handleGoogleAuth('register')}>
                Sign In with Google
              </button>
              <div className="auth-divider">OR</div>
              <div
                className="auth-progress-field"
                style={getFieldProgressStyle(registerName.trim().length > 0)}
              >
                <input
                  type="text"
                  placeholder="Fullname"
                  autoComplete="off"
                  value={registerName}
                  onChange={(event) => setRegisterName(event.target.value)}
                  className="auth-input-field"
                />
              </div>
              <div
                className="auth-progress-field"
                style={getFieldProgressStyle(registerEmail.trim().length > 0)}
              >
                <input
                  type="email"
                  placeholder="Email"
                  autoComplete="off"
                  value={registerEmail}
                  onChange={(event) => setRegisterEmail(event.target.value)}
                  className="auth-input-field"
                />
              </div>
              <div
                className="auth-progress-field"
                style={getFieldProgressStyle(registerPassword.trim().length > 0)}
              >
                <input
                  type="password"
                  placeholder="Password"
                  autoComplete="new-password"
                  value={registerPassword}
                  onChange={(event) => setRegisterPassword(event.target.value)}
                  className="auth-input-field"
                />
              </div>
              <div className="auth-role-field">
                <label>Role(s)</label>
                <div
                  className="auth-progress-field"
                  style={getFieldProgressStyle(registerRoles.length > 0)}
                >
                  <button
                    type="button"
                    className="auth-role-trigger"
                    onClick={() => setIsRolePickerOpen(true)}
                    aria-haspopup="dialog"
                    aria-expanded={isRolePickerOpen}
                  >
                    <span>{selectedRoleLabels}</span>
                    <span className="auth-role-caret">v</span>
                  </button>
                </div>
              </div>
              <button className="auth-primary" type="button" onClick={handleRegister}>
                CREATE ACCOUNT
              </button>
              {notice && <p className={`auth-notice ${noticeTone}`}>{notice}</p>}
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

      {isRolePickerOpen && (
        <div
          className="auth-role-modal-backdrop"
          onClick={() => setIsRolePickerOpen(false)}
        >
          <div
            className="auth-role-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Select roles"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="auth-role-modal-head">
              <h3>Select Role(s)</h3>
              <button type="button" onClick={() => setIsRolePickerOpen(false)}>
                Close
              </button>
            </div>
            <p className="auth-role-note">
              Multi-select enabled. CEO and Vice President can only be single-role.
            </p>
            <div className="auth-role-window">
              {Object.entries(groupedRoleOptions).map(([groupName, roles]) => (
                <div key={groupName} className="auth-role-group">
                  <p>{groupName}</p>
                  <div className="auth-role-options">
                    {roles.map((role) => (
                      <button
                        key={role.value}
                        type="button"
                        className={`auth-role-option ${
                          registerRoles.includes(role.value) ? 'selected' : ''
                        }`}
                        onClick={() => toggleRegisterRole(role.value)}
                      >
                        <span className="auth-role-option-title">{role.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

export default LoginPage
