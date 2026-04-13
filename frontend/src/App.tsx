import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import LoginPage from './auth/loginPage'
import LoadingPage from './loading/loadingPage'
import AboutPage from './pages/aboutPage'
import HomePage from './pages/homePage'
import LandingPage from './pages/landingPage'
import DocumentIntake from './pages/features/document-processing/documentIntake'
import FieldExtractionEngine from './pages/features/document-processing/fieldExtractionEngine'
import OCREvaluation from './pages/features/document-processing/OCREvaluation'
import DocumentClassification from './pages/features/document-processing/documentClassification'
import ReviewCorrection from './pages/features/document-processing/reviewCorrection'
import ChatInterface from './pages/features/ai-assistant/chatInterface'
import MismatchChecks from './pages/features/workflow-and-exception-detection/mismatch_checks'
import RoleBasedAccess from './pages/features/governance-and-security/roleBasedAccess'

const LOADING_DURATION_MS = 600
const AUTH_ROUTES = new Set(['/login', '/register'])

function RoutedApp() {
  const location = useLocation()
  const [displayLocation, setDisplayLocation] = useState(location)
  const [pendingLocation, setPendingLocation] = useState(location)
  const [isLoading, setIsLoading] = useState(false)
  const isFirstRender = useRef(true)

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
      <Route path="/about" element={<AboutPage />} />
      <Route path="/features/document-intake" element={<DocumentIntake />} />
      <Route path="/features/ocr-evaluation" element={<OCREvaluation />} />
      <Route
        path="/features/document-classification"
        element={<DocumentClassification />}
      />
      <Route
        path="/features/field-extraction"
        element={<FieldExtractionEngine />}
      />
      <Route path="/features/review-correction" element={<ReviewCorrection />} />
      <Route path="/features/mismatch-checks" element={<MismatchChecks />} />
      <Route path="/features/ai-assistant/chat" element={<ChatInterface />} />
      <Route path="/features/role-based-access" element={<RoleBasedAccess />} />
      <Route path="/register" element={<LoginPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/loading" element={<LoadingPage />} />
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


