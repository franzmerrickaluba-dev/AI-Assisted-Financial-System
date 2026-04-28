export type AppRole = 'admin' | 'employee' | 'viewer'
export type AssignableRole = 'admin' | 'employee'
export type StoredAccount = {
  id?: number
  name: string
  email: string
  role: AssignableRole
  jobTitle: string
}

type AuthSession = {
  name: string
  email: string
  role: AppRole
  jobTitle: string
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8000'
const SESSION_KEY = 'ai_finance_session'
const LEGACY_SESSION_ROLE_KEY = 'ai_finance_role'
const LEGACY_SESSION_IDENTITY_KEY = 'ai_finance_identity'
const LEGACY_ACCOUNTS_KEY = 'ai_finance_accounts'

export const AUTH_SESSION_CHANGED_EVENT = 'auth-session-changed'

const ADMIN_KEYWORDS = ['ceo', 'it', 'developer']

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

function clearLegacyLocalStorage(): void {
  localStorage.removeItem(LEGACY_SESSION_ROLE_KEY)
  localStorage.removeItem(LEGACY_SESSION_IDENTITY_KEY)
  localStorage.removeItem(LEGACY_ACCOUNTS_KEY)
}

function readSession(): AuthSession | null {
  clearLegacyLocalStorage()
  const raw = sessionStorage.getItem(SESSION_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as AuthSession
    if (!parsed?.email || !parsed?.role) return null
    return parsed
  } catch {
    return null
  }
}

function persistSession(session: AuthSession): void {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_CHANGED_EVENT))
}

async function postJson<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  let payload: any = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    const message =
      payload?.detail ||
      payload?.message ||
      `Request failed (${response.status})`
    throw new Error(String(message))
  }

  return payload as T
}

export function resolveRoleFromIdentity(identity: string): AppRole {
  const normalized = identity.trim().toLowerCase()
  return ADMIN_KEYWORDS.some((keyword) => normalized.includes(keyword))
    ? 'admin'
    : 'employee'
}

export function setAuthSession(
  identity: string,
  roleOverride?: AppRole,
  nameOverride?: string,
  jobTitleOverride?: string
): AppRole {
  const role = roleOverride ?? resolveRoleFromIdentity(identity)
  const name = nameOverride?.trim() || getDisplayNameFromIdentity(identity)
  const jobTitle = jobTitleOverride?.trim() || ''
  persistSession({
    name,
    email: normalizeEmail(identity),
    role,
    jobTitle,
  })
  return role
}

export function clearAuthSession(): void {
  sessionStorage.removeItem(SESSION_KEY)
  clearLegacyLocalStorage()
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_CHANGED_EVENT))
}

export function getCurrentIdentity(): string {
  return readSession()?.email ?? ''
}

export function getDisplayNameFromIdentity(identity: string): string {
  const session = readSession()
  if (session?.name) return session.name
  if (!identity) return 'Guest'
  if (identity.includes('@')) return identity.split('@')[0]
  return identity
}

export function getCurrentJobTitle(): string {
  return readSession()?.jobTitle || ''
}

export async function findAccountByEmail(email: string): Promise<StoredAccount | null> {
  const payload = await postJson<{ exists: boolean; user: any | null }>(
    '/auth/check-email',
    { email: normalizeEmail(email) }
  )
  if (!payload.exists || !payload.user) return null
  return {
    id: payload.user.id,
    name: payload.user.name,
    email: payload.user.email,
    role: payload.user.role === 'admin' ? 'admin' : 'employee',
    jobTitle: payload.user.job_title || '',
  }
}

export async function registerAccount(payload: {
  name: string
  email: string
  password: string
  role: AssignableRole
  jobTitle: string
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await postJson<{ user: any }>('/auth/register', {
      name: payload.name,
      email: payload.email,
      password: payload.password,
      role: payload.role,
      job_title: payload.jobTitle,
    })
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : 'Registration failed.' }
  }
}

export async function authenticateWithPassword(
  email: string,
  password: string
): Promise<StoredAccount | null> {
  try {
    const payload = await postJson<{ user: any }>('/auth/login', {
      email: normalizeEmail(email),
      password,
    })
    if (!payload.user) return null
    return {
      id: payload.user.id,
      name: payload.user.name,
      email: payload.user.email,
      role: payload.user.role === 'admin' ? 'admin' : 'employee',
      jobTitle: payload.user.job_title || '',
    }
  } catch {
    return null
  }
}

export function getCurrentRole(): AppRole {
  const session = readSession()
  if (!session) return 'viewer'
  return session.role === 'admin' || session.role === 'employee'
    ? session.role
    : 'viewer'
}

export function canAccessPath(pathname: string, role: AppRole): boolean {
  if (pathname === '/features/role-based-access') {
    return role === 'admin' || role === 'employee'
  }
  if (pathname.startsWith('/features')) {
    return role === 'admin'
  }
  return true
}
