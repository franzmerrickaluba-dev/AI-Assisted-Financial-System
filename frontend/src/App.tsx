import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import LoginPage from './auth/loginPage'
import {
  AUTH_SESSION_CHANGED_EVENT,
  canAccessPath,
  getCurrentRole,
  type AppRole,
} from './auth/rbac'
import LoadingPage from './loading/loadingPage'
import AboutPage from './pages/aboutPage'
import HomePage from './pages/homePage'
import LandingPage from './pages/landingPage'
import SettingsPage from './pages/settings'
import DocumentIntake from './pages/features/document-processing/documentIntake'
import FieldExtractionEngine from './pages/features/document-processing/fieldExtractionEngine'
import OCREvaluation from './pages/features/document-processing/OCREvaluation'
import DocumentClassification from './pages/features/document-processing/documentClassification'
import ReviewCorrection from './pages/features/document-processing/reviewCorrection'
import ChatInterface from './pages/features/ai-assistant/chatInterface'
import MismatchChecks from './pages/features/workflow-and-exception-detection/mismatch_checks'
import MissingFieldAlerts from './pages/features/workflow-and-exception-detection/missing_field_alerts'
import DuplicateDetection from './pages/features/workflow-and-exception-detection/duplicate_detection'
import RoleBasedAccess from './pages/features/governance-and-security/roleBasedAccess'
import RepositorySetup from './pages/features/mobilization/RepositorySetup'
import TaskBoard from './pages/features/mobilization/TaskBoard'
import DocumentTaxonomy from './pages/features/mobilization/DocumentTaxonomy'

const LOADING_DURATION_MS = 600
const AUTH_ROUTES = new Set(['/login', '/register'])

function AccessDenied({ role }: { role: AppRole }) {
  return (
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
          Your current role: <strong>{role}</strong>
        </p>
      </div>
    </section>
  )
}

function RoutedApp() {
  const location = useLocation()
  const [role, setRole] = useState<AppRole>(() => getCurrentRole())
  const [displayLocation, setDisplayLocation] = useState(location)
  const [pendingLocation, setPendingLocation] = useState(location)
  const [isLoading, setIsLoading] = useState(false)
  const isFirstRender = useRef(true)

  useEffect(() => {
    const updateRole = () => setRole(getCurrentRole())
    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, updateRole)
    window.addEventListener('storage', updateRole)
    return () => {
      window.removeEventListener(AUTH_SESSION_CHANGED_EVENT, updateRole)
      window.removeEventListener('storage', updateRole)
    }
  }, [])

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }

    if (location.pathname !== displayLocation.pathname) {
      if (location.pathname === '/loading') {
        setDisplayLocation(location)
        setIsLoading(false)
        return
      }

      const isAuthTransition =
        AUTH_ROUTES.has(location.pathname) || AUTH_ROUTES.has(displayLocation.pathname)
      if (isAuthTransition) {
        setDisplayLocation(location)
        setIsLoading(false)
        return
      }

      setPendingLocation(location)
      setIsLoading(true)
    }
  }, [location, displayLocation.pathname])

  if (isLoading) {
    return (
      <LoadingPage
        durationMs={LOADING_DURATION_MS}
        completionDelayMs={200}
        onComplete={() => {
          setDisplayLocation(pendingLocation)
          setIsLoading(false)
        }}
      />
    )
  }

  return (
    <Routes location={displayLocation}>
      <Route path="/" element={<LandingPage />} />
      <Route path="/home" element={<HomePage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route
        path="/features/document-intake"
        element={
          canAccessPath('/features/document-intake', role) ? <DocumentIntake /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/ocr-evaluation"
        element={
          canAccessPath('/features/ocr-evaluation', role) ? <OCREvaluation /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/document-classification"
        element={
          canAccessPath('/features/document-classification', role) ? <DocumentClassification /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/field-extraction"
        element={
          canAccessPath('/features/field-extraction', role) ? <FieldExtractionEngine /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/review-correction"
        element={
          canAccessPath('/features/review-correction', role) ? <ReviewCorrection /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/missing-field-alerts"
        element={
          canAccessPath('/features/missing-field-alerts', role) ? <MissingFieldAlerts /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/mismatch-checks"
        element={
          canAccessPath('/features/mismatch-checks', role) ? <MismatchChecks /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/duplicate-detection"
        element={
          canAccessPath('/features/duplicate-detection', role) ? (
            <DuplicateDetection />
          ) : (
            <AccessDenied role={role} />
          )
        }
      />
      <Route
        path="/features/ai-assistant/chat"
        element={
          canAccessPath('/features/ai-assistant/chat', role) ? <ChatInterface /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/role-based-access"
        element={
          canAccessPath('/features/role-based-access', role) ? <RoleBasedAccess /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/repository-setup"
        element={
          canAccessPath('/features/repository-setup', role) ? <RepositorySetup /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/task-board"
        element={
          canAccessPath('/features/task-board', role) ? <TaskBoard /> : <AccessDenied role={role} />
        }
      />
      <Route
        path="/features/document-taxonomy"
        element={
          canAccessPath('/features/document-taxonomy', role) ? <DocumentTaxonomy /> : <AccessDenied role={role} />
        }
      />
      <Route path="/register" element={<LoginPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/loading" element={<LoadingPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <RoutedApp />
    </BrowserRouter>
  )
}

export default App
