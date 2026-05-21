import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCurrentUser, type AppRole } from '../../../auth/rbac'
import './mobilization.css'

interface Task {
  id: number
  title: string
  description: string
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED'
  deadline: string
  creator_name: string
  assignee_name: string
  created_at: string
}

interface User {
  id: number
  name: string
  role: AppRole
}

export default function TaskBoard() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const navigate = useNavigate()
  const user = getCurrentUser()
  const userRole = user?.role as AppRole
  const userId = user?.id

  const isManagement = ['admin', 'ceo', 'vp'].includes(userRole)

  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    assignee_id: '',
    deadline: ''
  })

  useEffect(() => {
    fetchTasks()
    if (isManagement) {
      fetchUsers()
    }
  }, [userId, userRole])

  const fetchTasks = () => {
    fetch(`http://localhost:8000/api/tasks?user_id=${userId}&role=${userRole}`)
      .then(res => res.json())
      .then(data => {
        setTasks(data.tasks)
        setLoading(false)
      })
  }

  const fetchUsers = () => {
    fetch('http://localhost:8000/auth/users')
      .then(res => res.json())
      .then(data => setUsers(data.users))
  }

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault()
    fetch('http://localhost:8000/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...newTask,
        creator_id: userId,
        assignee_id: parseInt(newTask.assignee_id)
      })
    }).then(() => {
      setShowModal(false)
      setNewTask({ title: '', description: '', assignee_id: '', deadline: '' })
      fetchTasks()
    })
  }

  const updateStatus = (taskId: number, status: string) => {
    fetch(`http://localhost:8000/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    }).then(() => fetchTasks())
  }

  const deleteTask = (taskId: number) => {
    if (!confirm('Are you sure you want to delete this task?')) return
    fetch(`http://localhost:8000/api/tasks/${taskId}`, { method: 'DELETE' })
      .then(() => fetchTasks())
  }

  const TaskIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  )

  const CalendarIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  )

  const BackIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m15 18-6-6 6-6"/>
    </svg>
  )

  return (
    <div className="mobilization-page">
      <header className="mobilization-header">
        <button onClick={() => navigate('/home')} className="back-button">
          <BackIcon /> Back to Home
        </button>
        <div className="header-title-row">
          <div>
            <h1>Task Board</h1>
            <p>Assign responsibilities, track progress, and coordinate department activities.</p>
          </div>
          {isManagement && (
            <button className="add-task-btn" onClick={() => setShowModal(true)}>
              <TaskIcon /> Create New Task
            </button>
          )}
        </div>
      </header>

      <div className="mobilization-content">
        {loading ? (
          <div className="loading-state">
            <div className="spinner"></div>
            Syncing task data...
          </div>
        ) : (
          <div className="task-columns">
            {(['TODO', 'IN_PROGRESS', 'COMPLETED'] as const).map((status, index) => (
              <div key={status} className={`task-column status-${status}`} style={{ animationDelay: `${index * 0.1}s`, animationName: 'slideUp', animationFillMode: 'backwards', animationDuration: '0.6s' }}>
                <h2>{status.replace('_', ' ')}</h2>
                <div className="task-list">
                  {tasks.filter(t => t.status === status).map(task => (
                    <div key={task.id} className="task-card">
                      <div className="task-card-header">
                        <h3>{task.title}</h3>
                        {isManagement && (
                          <button 
                            className="delete-task-btn" 
                            onClick={() => deleteTask(task.id)}
                            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '1.5rem', lineHeight: 1 }}
                          >
                            &times;
                          </button>
                        )}
                      </div>
                      <p className="task-desc">{task.description}</p>
                      
                      <div className="task-meta-grid">
                        <div className="task-meta-item">
                          <label>Assigned To</label>
                          <span>{task.assignee_name}</span>
                        </div>
                        <div className="task-meta-item">
                          <label>Deadline</label>
                          <span>
                            {task.deadline ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <CalendarIcon /> {new Date(task.deadline).toLocaleDateString()}
                              </div>
                            ) : 'No date'}
                          </span>
                        </div>
                        <div className="task-meta-item">
                          <label>Created By</label>
                          <span>{task.creator_name}</span>
                        </div>
                      </div>

                      <div className="task-actions">
                        {status !== 'TODO' && (
                          <button onClick={() => updateStatus(task.id, 'TODO')}>To Do</button>
                        )}
                        {status !== 'IN_PROGRESS' && (
                          <button onClick={() => updateStatus(task.id, 'IN_PROGRESS')}>In Progress</button>
                        )}
                        {status !== 'COMPLETED' && (
                          <button onClick={() => updateStatus(task.id, 'COMPLETED')}>Complete</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h2>Create New Task</h2>
            <form onSubmit={handleCreateTask}>
              <div className="form-group">
                <label>Task Title</label>
                <input
                  required
                  placeholder="What needs to be done?"
                  value={newTask.title}
                  onChange={e => setNewTask({ ...newTask, title: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  placeholder="Add more details about this task..."
                  rows={4}
                  value={newTask.description}
                  onChange={e => setNewTask({ ...newTask, description: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Assign To</label>
                <select
                  required
                  value={newTask.assignee_id}
                  onChange={e => setNewTask({ ...newTask, assignee_id: e.target.value })}
                >
                  <option value="">Select an employee...</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Deadline</label>
                <input
                  type="date"
                  value={newTask.deadline}
                  onChange={e => setNewTask({ ...newTask, deadline: e.target.value })}
                />
              </div>
              <div className="modal-actions">
                <button type="button" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="primary">Confirm Task</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
