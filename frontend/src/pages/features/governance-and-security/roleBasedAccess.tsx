import { useNavigate } from 'react-router-dom'
import { getCurrentIdentity, getCurrentJobTitle, getCurrentRole, getDisplayNameFromIdentity } from '../../../auth/rbac'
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
  const identity = getCurrentIdentity()
  const displayName = getDisplayNameFromIdentity(identity)
  const accessLevel = getCurrentRole()
  const roleTitle = getCurrentJobTitle()
  const roleTier = getRoleTier(roleTitle, accessLevel)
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

  const users: UserRow[] = identity
    ? [
        {
          initials: currentUserInitials,
          name: displayName,
          email: identity,
          role: roleTitle,
          authAt: 'Current session',
          status: 'Active',
        },
      ]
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
  const hierarchyLines = [
    'Super Admin',
    '  |',
    'Rare Admin',
    '  |',
    'Admin',
    '  |',
    'Super Employees',
    '  |',
    'Rare Employees',
    '  |',
    'Employees',
  ]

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
          <button type="button">Infrastructure</button>
          <button type="button">Personnel</button>
          <button type="button" className="active">Permissions</button>
          <button type="button">Analytics</button>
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
            <input type="text" placeholder="Search infrastructure or personnel..." />
          </div>
          <div className="rbac-user-box">
            <div>
              <strong>{currentUser.name || 'No user loaded'}</strong>
              <small>{currentUser.title || 'No role assigned'}</small>
            </div>
            <div className="rbac-avatar">{currentUser.initials || '--'}</div>
          </div>
        </header>

        <section className="rbac-content">
          {isReadOnly && (
            <div className="rbac-readonly-banner">
              View-only mode: Employees can view Role-Based Access but cannot edit.
            </div>
          )}
          {requiresCeoApproval && (
            <div className="rbac-readonly-banner">
              Admin mode: edits are allowed, but changes require CEO approval.
            </div>
          )}
          <div className="rbac-header-row">
            <div>
              <span className="rbac-kicker">Operational Security</span>
              <h1>Role Management and Access Control</h1>
            </div>
            <div className="rbac-audit-box">
              <span>Last Security Audit</span>
              <strong>{lastSecurityAudit || 'No audit data available'}</strong>
            </div>
          </div>

          <section className="rbac-org-tree" aria-label="Employee hierarchy">
            <h3>Employee Hierarchy</h3>
            <pre>{hierarchyLines.join('\n')}</pre>
          </section>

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
              <p>Showing 0 to 0 of 0 entries</p>
            </div>
          </section>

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

          <div className="rbac-page-actions">
            <button type="button" onClick={() => navigate('/home')}>Back to Home</button>
          </div>
        </section>
      </main>
    </div>
  )
}

export default RoleBasedAccess
