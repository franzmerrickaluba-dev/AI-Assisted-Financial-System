import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import logoAIsquared from '../assets/AI_assisted_Logo.png'
import documentProcessingOverview from '../assets/landing-document-processing-overview.png'
import documentIntakeUpload from '../assets/landing-document-intake-upload.png'
import documentValidationDemo from '../assets/landing-document-validation-demo.gif'
import './landingPage.css'

type LandingPageProps = {
  onSignUp?: () => void
  onLogIn?: () => void
}

function LandingPage({ onSignUp, onLogIn }: LandingPageProps) {
  const navigate = useNavigate()
  const [activeSlide, setActiveSlide] = useState(0)
  const handleSignUp = onSignUp ?? (() => navigate('/register'))
  const handleLogIn = onLogIn ?? (() => navigate('/login'))
  const slides = [documentProcessingOverview, documentIntakeUpload, documentValidationDemo]

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % slides.length)
    }, 3200)
    return () => window.clearInterval(timer)
  }, [slides.length])

  const showPreviousSlide = () => {
    setActiveSlide((current) => (current - 1 + slides.length) % slides.length)
  }

  const showNextSlide = () => {
    setActiveSlide((current) => (current + 1) % slides.length)
  }

  return (
    <main className="landing">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="brand-text">
            <span className="brand-title">AI-ASSISTED FINANCIAL</span>
            <span className="brand-subtitle">DOCUMENT PROCESSING SYSTEM</span>
          </div>
        </div>
        <div className="nav-links" aria-hidden="true"></div>
        <div className="actions">
          <button className="btn solid" type="button" onClick={handleLogIn}>
            Log In
          </button>
          <button className="btn ghost" type="button" onClick={handleSignUp}>
            Sign Up
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Knottical Power Energy Corporation</p>
          <h1>Modernize financial document intelligence in one clean flow.</h1>
          <p className="description">Fuel distribution sector in the Philippines.</p>
          <p className="description muted">
            Knottical Power Energy Corporation is a prominent player in the fuel
            distribution sector in the Philippines. The company is located at
            Cebu Yacht Club in Ibo Lapu-lapu, Cebu, and is known for its
            reliable and efficient fuel delivery services to various industries,
            including shipping, transportation, and construction. The company's
            commitment to customer satisfaction is evident in their
            state-of-the-art storage facilities and the expertise of their team
            of professionals.
          </p>
          <div className="cta-row">
            <button className="btn solid" type="button" onClick={handleSignUp}>
              Get Started
            </button>
          </div>
        </div>

        <aside className="hero-carousel" aria-label="Showcase">
          <button
            className="carousel-arrow left"
            type="button"
            aria-label="Previous slide"
            onClick={showPreviousSlide}
          >
            {'<'}
          </button>
          <div className="carousel-screen">
            <img src={slides[activeSlide]} alt={`Product preview slide ${activeSlide + 1}`} />
          </div>
          <button
            className="carousel-arrow right"
            type="button"
            aria-label="Next slide"
            onClick={showNextSlide}
          >
            {'>'}
          </button>
        </aside>
      </section>

      <section className="landing-sections">
        <article className="landing-card">
          <h2>Aero-Knottical Power</h2>
          <p>
            Aero-Knottical Power Corp. is a premier fuel distribution and
            storage facility located at the Cebu Yacht Club in Ibo, Lapu-Lapu
            City, Cebu. It specializes in handling and storing a wide range of
            fuels and other flammable substances safely and securely.
          </p>
        </article>
        <article className="landing-card">
          <h2>Knottical Power Energy</h2>
          <p>
            Knottical Power Energy Corporation operates as an energy company in
            Lapu-Lapu City, Philippines, spanning oil and gas exploration,
            production, trading, and green energy solutions including solar and
            wind power development.
          </p>
        </article>
        <article className="landing-card">
          <h2>Dealogikal</h2>
          <p>
            Dealogikal was a digital marketplace and procurement platform
            designed to simplify commodities trading and procurement by
            connecting buyers and sellers through automated and competitive
            processes.
          </p>
        </article>
      </section>

      <footer className="footer">
        <p>Footer · Privacy · Terms · Contact</p>
      </footer>
    </main>
  )
}

export default LandingPage
