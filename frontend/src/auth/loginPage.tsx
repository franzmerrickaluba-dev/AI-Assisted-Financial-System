import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import logoAIsquared from '../assets/AI_assisted_Logo.png'

type LoginPageProps = {
  onSignUp?: () => void
}

const styles: { [key: string]: React.CSSProperties } = {
  container: {
    height: '100vh',
    width: '100vw',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background:
      'radial-gradient(ellipse at top, #a78bfa 0%, #7c3aed 30%, #4c1d95 60%, #1e1b4b 90%, #000000 100%)',
    color: '#fff',
    fontFamily: 'inherit',
    overflow: 'hidden',
    gap: '24px',
  },
  header: {
    textAlign: 'center',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0px',
  },
  logoDiamond: {
    width: '76px',
    height: '76px',
    borderRadius: '20px',
    background: 'transparent',
    display: 'grid',
    placeItems: 'center',
    boxShadow: 'none',
  },
  logoImage: {
    width: '64px',
    height: '64px',
    objectFit: 'cover',
    borderRadius: '12px',
  },
  title: {
    fontSize: '18px',
    letterSpacing: '2px',
    fontWeight: 800,
    margin: 0,
    textTransform: 'uppercase',
    color: '#0b0716',
  },
  subtitle: {
    display: 'block',
    fontSize: '11px',
    fontWeight: 400,
    letterSpacing: '4px',
    marginTop: '4px',
    opacity: 0.8,
    textTransform: 'uppercase',
    color: 'rgba(11, 7, 22, 0.7)',
  },
  card: {
    width: '860px',
    height: '480px',
    display: 'flex',
    background: 'rgba(255, 255, 255, 0.06)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    borderRadius: '24px',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    boxShadow: '0 25px 50px rgba(0,0,0,0.45)',
    overflow: 'hidden',
  },
  signInSection: {
    flex: 1.1,
    padding: '42px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    background: 'transparent',
  },
  sectionTitle: {
    fontFamily: 'monospace',
    fontSize: '20px',
    marginBottom: '18px',
    letterSpacing: '6px',
  },
  googleBtn: {
    width: '100%',
    padding: '10px',
    background: 'rgba(255, 255, 255, 0.12)',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '6px',
    color: '#fff',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    fontSize: '12px',
  },
  separator: {
    display: 'flex',
    alignItems: 'center',
    width: '100%',
    margin: '20px 0',
    fontSize: '11px',
    color: '#ddd',
    letterSpacing: '2px',
  },
  separatorLine: {
    flex: 1,
    height: '1px',
    background: 'rgba(255, 255, 255, 0.2)',
    margin: '0 12px',
  },
  form: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  input: {
    padding: '12px',
    marginBottom: '14px',
    background: 'rgba(255, 255, 255, 0.14)',
    border: '1px solid rgba(255, 255, 255, 0.18)',
    borderRadius: '8px',
    color: '#fff',
    outline: 'none',
  },
  forgotLink: {
    fontSize: '11px',
    color: 'rgba(255,255,255,0.6)',
    textDecoration: 'none',
    marginBottom: '20px',
    textAlign: 'center',
  },
  loginBtn: {
    width: '140px',
    padding: '10px',
    background: '#6a4cff',
    border: 'none',
    borderRadius: '8px',
    color: '#fff',
    fontWeight: 'bold',
    cursor: 'pointer',
    alignSelf: 'center',
    textTransform: 'uppercase',
    letterSpacing: '2px',
    fontSize: '12px',
  },
  indicator: {
    height: '6px',
    borderRadius: '999px',
    background: 'rgba(255,255,255,0.15)',
    marginTop: '16px',
    overflow: 'hidden',
  },
  indicatorFill: {
    height: '100%',
    background: 'linear-gradient(90deg, #c5a4ff, #6b49ff)',
  },
  welcomePanel: {
    flex: 1,
    background:
      'linear-gradient(160deg, rgba(150, 108, 236, 0.75), rgba(40, 22, 80, 0.95))',
    borderRadius: '160px 0 0 160px',
    padding: '48px 38px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: '18px',
  },
  welcomeTitle: {
    fontSize: '22px',
    lineHeight: 1.3,
    margin: 0,
  },
  welcomeText: {
    fontSize: '12px',
    color: 'rgba(255,255,255,0.75)',
    lineHeight: 1.6,
    margin: 0,
  },
  registerBtn: {
    width: '170px',
    padding: '10px',
    background: 'transparent',
    border: '1px solid rgba(255,255,255,0.4)',
    borderRadius: '8px',
    color: '#fff',
    fontSize: '12px',
    textTransform: 'uppercase',
    letterSpacing: '2px',
    cursor: 'pointer',
    alignSelf: 'center',
  },
}

function LoginPage({ onSignUp }: LoginPageProps) {
  const navigate = useNavigate()
  const handleSignUp = onSignUp ?? (() => navigate('/register'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const progressPercent = useMemo(() => {
    const filled = [email, password].filter((v) => v.trim().length > 0).length
    return (filled / 2) * 100
  }, [email, password])

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <div style={styles.logoDiamond}>
          <img src={logoAIsquared} alt="Logo" style={styles.logoImage} />
        </div>
        <div style={{ textAlign: 'left' }}>
          <h1 style={styles.title}>
            AI-ASSISTED FINANCIAL
            <span style={styles.subtitle}>DOCUMENT PROCESSING SYSTEM</span>
          </h1>
        </div>
      </header>

      <main style={styles.card}>
        <section style={styles.signInSection}>
          <h2 style={styles.sectionTitle}>SIGN IN</h2>
          <button style={styles.googleBtn}>
            <img
              src="https://www.gstatic.com/images/branding/product/1x/gsa_512dp.png"
              alt="Google"
              style={{ width: 16 }}
            />
            Sign In with Google
          </button>
          <div style={styles.separator}>
            <span style={styles.separatorLine}></span>
            OR
            <span style={styles.separatorLine}></span>
          </div>
          <form style={styles.form}>
            <input
              type="email"
              placeholder="Email"
              style={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Password"
              style={styles.input}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <span style={styles.forgotLink}>Forget your Password?</span>
            <button type="button" style={styles.loginBtn}>
              LOG IN
            </button>
          </form>
          <div style={styles.indicator}>
            <div style={{ ...styles.indicatorFill, width: `${progressPercent}%` }}></div>
          </div>
        </section>

        <section style={styles.welcomePanel}>
          <h2 style={styles.welcomeTitle}>Your Journey Begins Here!</h2>
          <p style={styles.welcomeText}>
            Streamlining financial workflows with intelligent automation, accuracy,
            and speed.
          </p>
          <button style={styles.registerBtn} onClick={handleSignUp}>
            Register
          </button>
        </section>
      </main>
    </div>
  )
}

export default LoginPage
