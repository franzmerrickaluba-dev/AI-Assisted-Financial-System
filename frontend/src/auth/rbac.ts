export type AppRole = 'admin' | 'employee' | 'viewer'
export type AssignableRole = 'admin' | 'employee'
export type StoredAccount = {
  id?: number
  name: string
  email: string
  role: AssignableRole
  jobTitle: string
  jobTitles?: string[]
  profileImageData?: string | null
}

export type RegisteredAccount = StoredAccount & {
  createdAt?: string
  updatedAt?: string
}

type AuthSession = {
  id: number
  name: string
  email: string
  role: AppRole
  jobTitle: string
  profileImageData?: string | null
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
    if (!parsed?.email || !parsed?.role || typeof parsed?.id !== 'number') return null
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
  id: number,
  identity: string,
  roleOverride?: AppRole,
  nameOverride?: string,
  jobTitleOverride?: string,
  profileImageDataOverride?: string | null
): AppRole {
  const role = roleOverride ?? resolveRoleFromIdentity(identity)
  const name = nameOverride?.trim() || getDisplayNameFromIdentity(identity)
  const jobTitle = jobTitleOverride?.trim() || ''
  persistSession({
    id,
    name,
    email: normalizeEmail(identity),
    role,
    jobTitle,
    profileImageData: profileImageDataOverride ?? null,
  })
  return role
}

export function clearAuthSession(): void {
  sessionStorage.removeItem(SESSION_KEY)
  clearLegacyLocalStorage()
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_CHANGED_EVENT))
}

export function getCurrentUser(): AuthSession | null {
  return readSession()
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

export function getCurrentProfileImage(): string {
  return readSession()?.profileImageData || ''
}

export function updateCurrentSessionProfileImage(profileImageData: string | null): void {
  const session = readSession()
  if (!session) return
  persistSession({
    ...session,
    profileImageData: profileImageData || null,
  })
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
    jobTitles: Array.isArray(payload.user.job_titles) ? payload.user.job_titles : undefined,
    profileImageData: payload.user.profile_image_data || null,
  }
}

export async function registerAccount(payload: {
  name: string
  email: string
  password: string
  role: AssignableRole
  jobTitle: string
  jobTitles?: string[]
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await postJson<{ user: any }>('/auth/register', {
      name: payload.name,
      email: payload.email,
      password: payload.password,
      role: payload.role,
      job_title: payload.jobTitle,
      job_titles: payload.jobTitles,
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
      jobTitles: Array.isArray(payload.user.job_titles) ? payload.user.job_titles : undefined,
      profileImageData: payload.user.profile_image_data || null,
    }
  } catch {
    return null
  }
}

export async function listRegisteredAccounts(): Promise<RegisteredAccount[]> {
  const response = await fetch(`${API_BASE}/auth/users`)
  if (!response.ok) {
    throw new Error(`Unable to load users (${response.status})`)
  }
  const payload = (await response.json()) as { users?: Array<any> }
  return (payload.users || []).map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'employee',
    jobTitle: user.job_title || '',
    jobTitles: Array.isArray(user.job_titles) ? user.job_titles : undefined,
    profileImageData: user.profile_image_data || null,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  }))
}

export async function updateProfileImage(
  email: string,
  profileImageData: string | null
): Promise<StoredAccount | null> {
  const payload = await postJson<{ user: any }>('/auth/profile-image', {
    email: normalizeEmail(email),
    profile_image_data: profileImageData,
  })
  if (!payload.user) return null
  const account: StoredAccount = {
    id: payload.user.id,
    name: payload.user.name,
    email: payload.user.email,
    role: payload.user.role === 'admin' ? 'admin' : 'employee',
    jobTitle: payload.user.job_title || '',
    jobTitles: Array.isArray(payload.user.job_titles) ? payload.user.job_titles : undefined,
    profileImageData: payload.user.profile_image_data || null,
  }
  const currentSession = readSession()
  if (currentSession && normalizeEmail(currentSession.email) === normalizeEmail(email)) {
    persistSession({
      ...currentSession,
      name: account.name,
      jobTitle: account.jobTitle,
      profileImageData: account.profileImageData || null,
    })
  }
  return account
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
    return role === 'admin' || role === 'employee'
  }
  return true
}
