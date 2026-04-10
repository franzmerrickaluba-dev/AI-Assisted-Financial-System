import { useNavigate } from 'react-router-dom'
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

const stats: StatCard[] = [
  { label: 'Total Users', value: '1,248', tag: '+12.5%' },
  { label: 'Active Roles', value: '24', tag: 'Stable' },
  { label: 'Security Alerts', value: '03', tag: 'Critical', tone: 'warning' },
  { label: 'Restricted Areas', value: '112', tag: 'Secure' },
]

const users: UserRow[] = [
  {
    initials: 'JS',
    name: 'Jordan Smith',
    email: 'j.smith@gasops.com',
    role: 'Pipeline Inspector',
    authAt: '2023-10-25 09:12',
    status: 'Active',
  },
  {
    initials: 'ML',
    name: 'Marcus Laurent',
    email: 'm.laurent@gasops.com',
    role: 'Control Room Lead',
    authAt: '2023-10-25 07:45',
    status: 'Warning',
  },
  {
    initials: 'SR',
    name: 'Sarah Rodriguez',
    email: 's.rod@gasops.com',
    role: 'Safety Supervisor',
    authAt: '2023-10-24 16:30',
    status: 'Restricted',
  },
  {
    initials: 'BK',
    name: 'Bill Kowalski',
    email: 'b.kowalski@gasops.com',
    role: 'Maintenance Tech',
    authAt: '2023-10-25 10:01',
    status: 'Active',
  },
]

const logEntries = [
  { title: 'Terminal #04 Auth Success', subtitle: 'User: M. Laurent', time: '14:02', tone: 'ok' },
  { title: 'Invalid Badge Attempt', subtitle: 'Sector: Central Storage', time: '13:58', tone: 'alert' },
  { title: 'New Role Created', subtitle: 'By: Admin_Chen', time: '13:42', tone: 'neutral' },
  { title: 'API Key Rotation', subtitle: 'System Service', time: '13:30', tone: 'neutral' },
]

function RoleBasedAccess() {
  const navigate = useNavigate()

  return (
    <div className="rbac-page">
      <aside className="rbac-sidebar">
        <div className="rbac-brand">
          <div className="rbac-brand-badge">GM</div>
          <div>
            <h2>GasOps Manager</h2>
            <p>Precision Control</p>
          </div>
        </div>

        <nav className="rbac-nav">
          <button type="button">Infrastructure</button>
          <button type="button">Personnel</button>
          <button type="button" className="active">Permissions</button>
          <button type="button">Analytics</button>
        </nav>

        <button type="button" className="rbac-add-role">Add New Role</button>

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
              <strong>Alex Chen</strong>
              <small>System Architect</small>
            </div>
            <div className="rbac-avatar">AC</div>
          </div>
        </header>

        <section className="rbac-content">
          <div className="rbac-header-row">
            <div>
              <span className="rbac-kicker">Operational Security</span>
              <h1>Role Management and Access Control</h1>
            </div>
            <div className="rbac-audit-box">
              <span>Last Security Audit</span>
              <strong>2023-10-24 14:32:01 UTC</strong>
            </div>
          </div>

          <div className="rbac-stats-grid">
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
                <p>All Departments | Active Only</p>
              </div>
              <button type="button">Export Manifest</button>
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
                        <button type="button">Manage Permissions</button>
                        <button type="button">View Activity</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rbac-table-footer">
              <p>Showing 1 to 4 of 1,248 entries</p>
              <div>
                <button type="button">1</button>
                <button type="button">2</button>
                <button type="button">3</button>
                <button type="button">312</button>
              </div>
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
                <img
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuCsjbtp5RK0zWzSrZZl3kVv1uQmm2hVi8i-KPnNzPee8ucOCKrQi3Ki4qlDeU2GrIMMeQvowAiF3Vd-dCNQKeRgtGVVcLEZVeeOT7scNtBtW2T4KWEs5TMNUHf4lDUrpkcSR2hcv_Sx2osTVZawfRGXAj-ZZJRYoWUPbuqqhWWdc4LyERMzjzJx9bFwb2hXWN_qcNYF_6nfoMe8UB2MQ_Lw7d7ZSPt_fkwOS_Vy51Y9a4JefNWJWoN6au8AaXtccRNeawObSMIA6Ao"
                  alt="Regional network map"
                />
              </div>
            </section>

            <section className="rbac-log-card">
              <h3>Access Log Stream</h3>
              <ul>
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
