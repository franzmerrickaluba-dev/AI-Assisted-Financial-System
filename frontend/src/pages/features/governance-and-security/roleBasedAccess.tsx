import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  getCurrentIdentity,
  getCurrentJobTitle,
  getCurrentRole,
  getDisplayNameFromIdentity,
  listRegisteredAccounts,
  type RegisteredAccount,
} from '../../../auth/rbac'
import { CurrentUserAvatar, ProfileAvatar, buildInitials } from '../../../components/ProfileAvatar'
import './roleBasedAccess.css'

type StatCard = {
  label: string
  value: string
  tag: string
  tone?: 'neutral' | 'warning'
}

type UserRow = {
  initials: string
  name: string
  email: string
  role: string
  authAt: string
  status: 'Active' | 'Warning' | 'Restricted'
}

type LogEntry = {
  title: string
  subtitle: string
  time: string
  tone: 'ok' | 'alert' | 'neutral'
}

type SidebarSection = 'infrastructure' | 'personnel' | 'permissions' | 'analytics'

type OrgRoleNode = {
  key: string
  label: string
  className: string
  avatarLabel?: string
}

const stats: StatCard[] = [
]

const logEntries: LogEntry[] = [
]

type RoleTier =
  | 'super_admin'
  | 'rare_admin'
  | 'admin'
  | 'super_employees'
  | 'rare_employees'
  | 'employees'
  | 'viewer'

const TIER_LABEL: Record<RoleTier, string> = {
  super_admin: 'Super Admin',
  rare_admin: 'Rare Admin',
  admin: 'Admin',
  super_employees: 'Super Employees',
  rare_employees: 'Rare Employees',
  employees: 'Employees',
  viewer: 'Viewer',
}

function getRoleTier(jobTitle: string, accessLevel: 'admin' | 'employee' | 'viewer'): RoleTier {
  const title = jobTitle.trim().toLowerCase()
  if (!title) {
    if (accessLevel === 'admin') return 'admin'
    if (accessLevel === 'employee') return 'employees'
    return 'viewer'
  }
  if (title === 'it head') return 'super_admin'
  if (title === 'chief executive officer') return 'rare_admin'
  if (title === 'vice president') return 'admin'
  if (
    title === 'accounting supervisor' ||
    title === 'operation officer' ||
    title === 'logistic officer' ||
    title === 'purchasing officer'
  ) {
    return 'super_employees'
  }
  if (title === 'it senior') return 'rare_employees'
  if (title) return 'employees'
  return 'viewer'
}

function RoleBasedAccess() {
  const navigate = useNavigate()
  const [activeSection, setActiveSection] = useState<SidebarSection>('permissions')
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredAccount[]>([])
  const [isUsersLoading, setIsUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedOrgRole, setSelectedOrgRole] = useState<OrgRoleNode | null>(null)
  const identity = getCurrentIdentity()
  const displayName = getDisplayNameFromIdentity(identity)
  const accessLevel = getCurrentRole()
  const roleTitle = getCurrentJobTitle()
  const roleTier = getRoleTier(roleTitle, accessLevel)
  const isAdmin = accessLevel === 'admin'
  const canEdit = roleTier === 'super_admin' || roleTier === 'rare_admin' || roleTier === 'admin'
  const canUpdate = roleTier === 'super_admin'
  const requiresCeoApproval = roleTier === 'admin'
  const currentUserInitials =
    displayName
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((chunk) => chunk[0]?.toUpperCase() ?? '')
      .join('') || '--'

  useEffect(() => {
    const loadRegisteredUsers = async () => {
      setIsUsersLoading(true)
      setUsersError('')
      try {
        const users = await listRegisteredAccounts()
        setRegisteredUsers(users)
      } catch (error) {
        setUsersError(error instanceof Error ? error.message : 'Unable to load personnel records.')
      } finally {
        setIsUsersLoading(false)
      }
    }

    loadRegisteredUsers()
  }, [])

  const formatAccountTimestamp = (value?: string) => {
    if (!value) return 'Unknown'
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString()
  }

  const users: UserRow[] = useMemo(
    () =>
      registeredUsers.map((user) => ({
        initials:
          user.name
            .split(/[\s._-]+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((chunk) => chunk[0]?.toUpperCase() ?? '')
            .join('') || '--',
        name: user.name,
        email: user.email,
        role:
          user.jobTitles && user.jobTitles.length > 0
            ? user.jobTitles.join(', ')
            : user.jobTitle || (user.role === 'admin' ? 'Admin' : 'Employee'),
        authAt: formatAccountTimestamp(user.updatedAt || user.createdAt),
        status: 'Active',
      })),
    [registeredUsers]
  )

  const filteredUsers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    if (!query) return users
    return users.filter((user) =>
      [user.name, user.email, user.role, user.status].some((value) =>
        value.toLowerCase().includes(query)
      )
    )
  }, [searchTerm, users])

  const orgRoleNodes = useMemo<OrgRoleNode[]>(
    () => [
      {
        key: 'chief executive officer',
        label: 'Chief Executive Officer',
        className: 'rbac-node-ceo',
        avatarLabel: 'CEO',
      },
      {
        key: 'vice president',
        label: 'Vice President',
        className: 'rbac-node-vp',
        avatarLabel: 'VP',
      },
      { key: 'it head', label: 'IT Head', className: 'rbac-node-it-head' },
      { key: 'accounting supervisor', label: 'Accounting Supervisor', className: 'rbac-node-accounting' },
      { key: 'operation officer', label: 'Operation Officer', className: 'rbac-node-operation' },
      { key: 'logistic officer', label: 'Logistic Officer', className: 'rbac-node-logistic' },
      { key: 'purchasing officer', label: 'Purchasing Officer', className: 'rbac-node-purchasing' },
      { key: 'it senior', label: 'IT Senior', className: 'rbac-node-it-senior' },
      { key: 'security', label: 'Security', className: 'rbac-node-security' },
      { key: 'caretaker', label: 'Caretaker', className: 'rbac-node-caretaker' },
      { key: 'utility personnel', label: 'Utility Personnel', className: 'rbac-node-utility' },
      { key: 'it junior', label: 'IT Junior', className: 'rbac-node-it-junior' },
    ],
    []
  )

  const employeesByRole = useMemo(() => {
    const grouped = new Map<string, Map<string, RegisteredAccount>>()
    registeredUsers.forEach((user) => {
      const titles =
        user.jobTitles && user.jobTitles.length > 0
          ? user.jobTitles
          : user.jobTitle
            ? [user.jobTitle]
            : []

      titles
        .map((title) => title.trim())
        .filter(Boolean)
        .forEach((title) => {
          const key = title.toLowerCase()
          const existing = grouped.get(key) ?? new Map<string, RegisteredAccount>()
          existing.set(String(user.id ?? user.email), user)
          grouped.set(key, existing)
        })
    })
    const finalized = new Map<string, RegisteredAccount[]>()
    grouped.forEach((value, key) => {
      finalized.set(key, Array.from(value.values()))
    })
    return finalized
  }, [registeredUsers])

  const selectedOrgEmployees = selectedOrgRole
    ? employeesByRole.get(selectedOrgRole.key) ?? []
    : []

  const isReadOnly = !canEdit
  const organization = {
    badge: currentUserInitials,
    name: displayName || 'No organization data',
    subtitle: identity || 'No profile loaded',
  }
  const currentUser = {
    name: displayName || 'No user loaded',
    title: `${roleTitle || 'No job title assigned'} (${TIER_LABEL[roleTier]})`,
    initials: currentUserInitials,
  }
  const lastSecurityAudit = ''
  const renderPlaceholderPanel = (title: string, body: string) => (
    <section className="rbac-table-card">
      <div className="rbac-table-head">
        <div>
          <h3>{title}</h3>
          <p>{body}</p>
        </div>
      </div>
    </section>
  )

  return (
    <div className="rbac-page">
      <aside className="rbac-sidebar">
        <div className="rbac-brand">
          <div className="rbac-brand-badge">{organization.badge || '--'}</div>
          <div>
            <h2>{organization.name || 'No organization data'}</h2>
            <p>{organization.subtitle || 'No profile loaded'}</p>
          </div>
        </div>

        <nav className="rbac-nav">
          <button
            type="button"
            className={activeSection === 'infrastructure' ? 'active' : ''}
            onClick={() => setActiveSection('infrastructure')}
          >
            Infrastructure
          </button>
          <button
            type="button"
            className={activeSection === 'personnel' ? 'active' : ''}
            onClick={() => setActiveSection('personnel')}
          >
            Personnel
          </button>
          <button
            type="button"
            className={activeSection === 'permissions' ? 'active' : ''}
            onClick={() => setActiveSection('permissions')}
            title={isAdmin ? 'Manage access control' : 'Restricted (admins only)'}
          >
            Permissions
          </button>
          <button
            type="button"
            className={activeSection === 'analytics' ? 'active' : ''}
            onClick={() => setActiveSection('analytics')}
          >
            Analytics
          </button>
        </nav>

        <button
          type="button"
          className="rbac-add-role"
          disabled={!canUpdate && !canEdit}
          title={
            canUpdate
              ? 'Add and update roles'
              : canEdit
                ? 'Edit roles (approval rules apply)'
                : 'View-only access for this role'
          }
        >
          Add New Role
        </button>

        <div className="rbac-side-footer">
          <button type="button">Settings</button>
          <button type="button">Support</button>
        </div>
      </aside>

      <main className="rbac-main">
        <header className="rbac-topbar">
          <div className="rbac-search-wrap">
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={
                activeSection === 'personnel'
                  ? 'Search registered personnel, email, or role...'
                  : 'Search infrastructure or personnel...'
              }
            />
          </div>
          <div className="rbac-user-box">
            <div>
              <strong>{currentUser.name || 'No user loaded'}</strong>
              <small>{currentUser.title || 'No role assigned'}</small>
            </div>
            <CurrentUserAvatar className="rbac-avatar" ariaLabel="Current user profile" />
          </div>
        </header>

        <section className="rbac-content">
          {!isAdmin && activeSection === 'personnel' && (
            <div className="rbac-readonly-banner">
              View-only mode: Employees can view Personnel but cannot manage permissions.
            </div>
          )}
          {activeSection === 'permissions' && !isAdmin && (
            <section
              style={{
                minHeight: '100svh',
                display: 'grid',
                placeItems: 'center',
                padding: '24px',
                background: 'linear-gradient(135deg, #f2f6ff 0%, #edf2ff 100%)',
              }}
            >
              <div
                style={{
                  maxWidth: '620px',
                  width: '100%',
                  border: '1px solid #d8e2ff',
                  borderRadius: '14px',
                  background: '#ffffff',
                  padding: '24px',
                  boxShadow: '0 18px 36px rgba(30, 52, 105, 0.08)',
                }}
              >
                <h2 style={{ margin: '0 0 10px', color: '#12264a' }}>Access Restricted</h2>
                <p style={{ margin: '0 0 10px', color: '#334a74' }}>
                  This section is currently available to Admin users only (IT developers and CEO).
                </p>
                <p style={{ margin: 0, color: '#4a5f89' }}>
                  Your current role: <strong>{accessLevel}</strong>
                </p>
              </div>
            </section>
          )}
          {activeSection === 'permissions' && isReadOnly && isAdmin && (
            <div className="rbac-readonly-banner">
              View-only mode: Employees can view Role-Based Access but cannot edit.
            </div>
          )}
          {activeSection === 'permissions' && requiresCeoApproval && (
            <div className="rbac-readonly-banner">
              Admin mode: edits are allowed, but changes require CEO approval.
            </div>
          )}
          <div className="rbac-header-row">
            <div>
              <span className="rbac-kicker">Operational Security</span>
              <h1>
                {activeSection === 'personnel'
                  ? 'Registered Personnel and Assigned Roles'
                  : activeSection === 'permissions'
                    ? 'Role Management and Access Control'
                    : activeSection === 'infrastructure'
                      ? 'Security Infrastructure Overview'
                      : 'Access Analytics'}
              </h1>
            </div>
            <div className="rbac-audit-box">
              <span>Last Security Audit</span>
              <strong>{lastSecurityAudit || 'No audit data available'}</strong>
            </div>
          </div>

          {activeSection === 'permissions' && isAdmin && (
            <div className="rbac-stats-grid">
              {stats.length === 0 && <p>No role-based access stats available.</p>}
              {stats.map((item) => (
                <article key={item.label} className={`rbac-stat-card ${item.tone === 'warning' ? 'warning' : ''}`}>
                  <div className="rbac-stat-top">
                    <span className="rbac-stat-label">{item.label}</span>
                    <span className="rbac-stat-tag">{item.tag}</span>
                  </div>
                  <p className="rbac-stat-value">{item.value}</p>
                </article>
              ))}
            </div>
          )}

          {activeSection === 'permissions' && isAdmin && (
            <section className="rbac-table-card">
              <div className="rbac-table-head">
                <div>
                  <h3>User Access Permissions</h3>
                  <p>No active access dataset loaded.</p>
                </div>
                <button
                  type="button"
                  disabled={!canEdit}
                  title={canEdit ? 'Export Manifest' : 'View-only access for this role'}
                >
                  Export Manifest
                </button>
              </div>

              <div className="rbac-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Employee Identity</th>
                      <th>Assigned Role</th>
                      <th>Last Authentication</th>
                      <th>Status Profile</th>
                      <th className="right">Administrative Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.length === 0 && (
                      <tr>
                        <td colSpan={5}>No user access records available.</td>
                      </tr>
                    )}
                    {users.map((row) => (
                      <tr key={row.email}>
                        <td>
                          <div className="rbac-employee-cell">
                            <span className="rbac-initials">{row.initials}</span>
                            <div>
                              <strong>{row.name}</strong>
                              <small>{row.email}</small>
                            </div>
                          </div>
                        </td>
                        <td>{row.role}</td>
                        <td className="mono">{row.authAt}</td>
                        <td>
                          <span className={`rbac-status ${row.status.toLowerCase()}`}>{row.status}</span>
                        </td>
                        <td className="right">
                          <button
                            type="button"
                            disabled={!canEdit}
                            title={canEdit ? 'Manage Permissions' : 'View-only access for this role'}
                          >
                            {requiresCeoApproval ? 'Submit for CEO Approval' : 'Manage Permissions'}
                          </button>
                          <button type="button">View Activity</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rbac-table-footer">
                <p>Showing {users.length === 0 ? 0 : 1} to {users.length} of {users.length} entries</p>
              </div>
            </section>
          )}

          {activeSection === 'personnel' && (
            <section className="rbac-table-card">
              <div className="rbac-table-head">
                <div>
                  <h3>Registered Personnel</h3>
                  <p>All people who have registered in the system and their assigned roles.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('permissions')}
                  title={isAdmin ? 'Open permissions view' : 'Open permissions (restricted for employees)'}
                >
                  Open Permissions
                </button>
              </div>

              <div className="rbac-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Person</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Registered / Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isUsersLoading && (
                      <tr>
                        <td colSpan={4}>Loading registered personnel...</td>
                      </tr>
                    )}
                    {!isUsersLoading && usersError && (
                      <tr>
                        <td colSpan={4}>{usersError}</td>
                      </tr>
                    )}
                    {!isUsersLoading && !usersError && filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={4}>No registered personnel found.</td>
                      </tr>
                    )}
                    {!isUsersLoading &&
                      !usersError &&
                      filteredUsers.map((row) => (
                        <tr key={row.email}>
                          <td>
                            <div className="rbac-employee-cell">
                              <span className="rbac-initials">{row.initials}</span>
                              <div>
                                <strong>{row.name}</strong>
                                <small>{row.status}</small>
                              </div>
                            </div>
                          </td>
                          <td>{row.email}</td>
                          <td>{row.role}</td>
                          <td className="mono">{row.authAt}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              <div className="rbac-table-footer">
                <p>
                  Showing {filteredUsers.length === 0 ? 0 : 1} to {filteredUsers.length} of {users.length} registered people
                </p>
              </div>
            </section>
          )}

          {activeSection === 'infrastructure' &&
            renderPlaceholderPanel(
              'Infrastructure',
              'Infrastructure controls are not connected yet. Switch to Personnel to view registered people or Permissions to manage access.'
            )}

          {activeSection === 'analytics' &&
            renderPlaceholderPanel(
              'Analytics',
              'Analytics is not connected yet. Switch to Personnel to review registered users and their roles.'
            )}

          {activeSection === 'permissions' && isAdmin && (
            <>
              <div className="rbac-bottom-grid">
                <section className="rbac-map-card">
                  <div className="rbac-map-head">
                    <div>
                      <h3>Regional Access Manifest</h3>
                      <p>Real-time terminal authorization distribution</p>
                    </div>
                  </div>
                  <div className="rbac-map-canvas">
                    <p>No regional manifest data available.</p>
                  </div>
                </section>

                <section className="rbac-log-card">
                  <h3>Access Log Stream</h3>
                  <ul>
                    {logEntries.length === 0 && <li className="neutral">No access logs available.</li>}
                    {logEntries.map((entry) => (
                      <li key={`${entry.title}-${entry.time}`} className={entry.tone}>
                        <div>
                          <strong>{entry.title}</strong>
                          <small>{entry.subtitle}</small>
                        </div>
                        <span>{entry.time}</span>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="rbac-full-log">View Full Log Audit</button>
                </section>
              </div>
            </>
          )}

          {activeSection === 'personnel' && (
            <section className="rbac-org-tree" aria-label="Employee hierarchy">
              <h3>Employee Hierarchy</h3>
              <div className="rbac-org-diagram">
                <svg
                  className="rbac-org-connectors"
                  viewBox="0 0 1120 530"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="rbac-org-arrow"
                      markerWidth="3"
                      markerHeight="3"
                      refX="2.8"
                      refY="1.5"
                      orient="auto"
                      markerUnits="strokeWidth"
                    >
                      <path d="M0 0 L3 1.5 L0 3 Z" fill="rgba(36, 31, 23, 0.92)" stroke="none" />
                    </marker>
                  </defs>
                  <path d="M560 98 V121" />
                  <path d="M276 121 H939" />
                  <path d="M276 121 V144" markerEnd="url(#rbac-org-arrow)" />
                  <path d="M939 121 V144" markerEnd="url(#rbac-org-arrow)" />
                  <path d="M370 193 H844" markerEnd="url(#rbac-org-arrow)" />

                  <path d="M276 242 V265" />
                  <path d="M86 265 H655" />
                  <path d="M86 265 V288" markerEnd="url(#rbac-org-arrow)" />
                  <path d="M276 265 V288" markerEnd="url(#rbac-org-arrow)" />
                  <path d="M465 265 V288" markerEnd="url(#rbac-org-arrow)" />
                  <path d="M655 265 V288" markerEnd="url(#rbac-org-arrow)" />

                  <path d="M370 386 V409" />
                  <path d="M181 409 H560" />
                  <path d="M181 409 V432" markerEnd="url(#rbac-org-arrow)" />
                  <path d="M370 409 V432" markerEnd="url(#rbac-org-arrow)" />
                  <path d="M560 409 V432" markerEnd="url(#rbac-org-arrow)" />

                  <path d="M939 242 V288" markerEnd="url(#rbac-org-arrow)" />
                  <path d="M939 386 V432" markerEnd="url(#rbac-org-arrow)" />
                </svg>

                {orgRoleNodes.map((node) => (
                  (() => {
                    const roleEmployees = employeesByRole.get(node.key) ?? []
                    const leadEmployee = roleEmployees[0]
                    const avatarName = leadEmployee?.name || node.label
                    const avatarImage = leadEmployee?.profileImageData || null
                    return (
                    <button
                      key={node.key}
                      type="button"
                      className={`rbac-org-node ${node.className}`}
                      onClick={() => setSelectedOrgRole(node)}
                      title="View employee"
                    >
                      {node.avatarLabel ? (
                        <ProfileAvatar
                          className="rbac-org-node-avatar"
                          name={avatarName}
                          imageSrc={avatarImage}
                          fallback={leadEmployee ? buildInitials(avatarName) : node.avatarLabel}
                          ariaLabel={`${node.label} avatar`}
                        />
                      ) : null}
                      <span className="rbac-org-node-label">{node.label}</span>
                      <span className="rbac-org-node-hover">View employee</span>
                    </button>
                    )
                  })()
                ))}
              </div>
            </section>
          )}

          <div className="rbac-page-actions">
            <button type="button" onClick={() => navigate('/home')}>Back to Home</button>
          </div>

          {selectedOrgRole ? (
            <div
              className="rbac-modal-backdrop"
              role="presentation"
              onClick={() => setSelectedOrgRole(null)}
            >
              <div
                className="rbac-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="rbac-org-modal-title"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="rbac-modal-head">
                  <div>
                    <p>Employee Directory</p>
                    <h3 id="rbac-org-modal-title">{selectedOrgRole.label}</h3>
                  </div>
                  <button type="button" onClick={() => setSelectedOrgRole(null)}>
                    Close
                  </button>
                </div>

                <div className="rbac-modal-body">
                  {selectedOrgEmployees.length === 0 ? (
                    <p>No employee is currently assigned to this role.</p>
                  ) : (
                    selectedOrgEmployees.map((employee) => (
                      <article key={employee.id ?? `${employee.email}-${employee.name}`} className="rbac-modal-employee">
                        <div className="rbac-modal-employee-copy">
                          <strong>{employee.name}</strong>
                          <span>{employee.email}</span>
                        </div>
                        <ProfileAvatar
                          className="rbac-modal-employee-avatar"
                          name={employee.name}
                          imageSrc={employee.profileImageData || null}
                          fallback={buildInitials(employee.name)}
                          ariaLabel={`${employee.name} avatar`}
                        />
                      </article>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  )
}

export default RoleBasedAccess
