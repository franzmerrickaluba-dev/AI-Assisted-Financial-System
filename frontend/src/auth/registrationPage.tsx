import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './registrationPage.css'

type RegistrationPageProps = {
  onLogIn?: () => void
}

function RegistrationPage({ onLogIn }: RegistrationPageProps) {
  const navigate = useNavigate()
  const handleLogIn = onLogIn ?? (() => navigate('/login'))
  const [formValues, setFormValues] = useState({
    fullname: '',
    email: '',
    password: '',
  })

  return (
    <div className="register-container">
      <header className="register-header">
        <div className="logo-diamond">
          <div className="logo-inner"></div>
        </div>
        <h1 className="register-title">
          AI-ASSISTED FINANCIAL
          <span className="register-subtitle">DOCUMENT PROCESSING SYSTEM</span>
        </h1>
      </header>

      <main className="register-card">
        <section className="welcome-panel">
          <h2 className="welcome-title">Continue Your Journey</h2>
          <p className="welcome-text">
            Set up your account and unlock intelligent financial tools.
          </p>
          <button className="login-btn" onClick={handleLogIn}>
            Log In
          </button>
        </section>

        <section className="register-section">
          <h2 className="section-title">REGISTER</h2>
          <form className="register-form">
            <input
              name="fullname"
              type="text"
              placeholder="Fullname"
              className="register-input"
              value={formValues.fullname}
              onChange={(e) => setFormValues((prev) => ({ ...prev, fullname: e.target.value }))}
              required
            />
            <input
              name="email"
              type="email"
              placeholder="Email"
              className="register-input"
              value={formValues.email}
              onChange={(e) => setFormValues((prev) => ({ ...prev, email: e.target.value }))}
              required
            />
            <input
              name="password"
              type="password"
              placeholder="Password"
              className="register-input"
              value={formValues.password}
              onChange={(e) => setFormValues((prev) => ({ ...prev, password: e.target.value }))}
              required
            />
            <div className="btn-container">
              <button type="button" className="create-btn">
                Create Account
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  )
}

export default RegistrationPage
