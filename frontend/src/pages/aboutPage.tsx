import { type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import logoAIsquared from '../assets/AI_assisted_Logo.png'
import './aboutPage.css'

function AboutPage() {
  const [activeTab, setActiveTab] = useState<'aero' | 'knottical' | 'dealogikal'>(
    'aero',
  )

  const contentMap: Record<typeof activeTab, ReactNode> = {
    aero: (
      <div className="about-panel-content">
        <h2>Aero-Knottical Power</h2>
        <p>
          Aero-Knottical Power Corp. is a premier fuel distribution and storage
          facility located at the Cebu Yacht Club in Ibo, Lapu-Lapu City, Cebu.
          The company specializes in handling and storing a wide range of fuels
          and other flammable substances safely and securely.
        </p>
        <ul>
          <li>
            Services: Fuel storage and distribution for yachts, pilots, and
            business clients, including retail fuels like fuel oil, wood, coal,
            and charcoal.
          </li>
          <li>
            Facility: State-of-the-art infrastructure with stringent safety
            protocols to ensure top-level service and protection.
          </li>
          <li>
            Location & Contact: Kiener Hills, Matumbo Road, 6015 Lapu-Lapu City,
            Cebu, Philippines.
          </li>
          <li>
            Business Profile: Operates under leadership from key executives such
            as Ira Jon S. Kiener, with a focus on quality, safety, and reliable
            service.
          </li>
        </ul>
        <p>
          Aero-Knottical Power is recognized as a trusted local partner for fuel
          storage and distribution needs for both commercial and personal
          clients.
        </p>
      </div>
    ),
    knottical: (
      <div className="about-panel-content">
        <h2>Knottical Power Energy</h2>
        <p>
          Knottical Power Energy Corporation operates as an energy company in
          Lapu-Lapu City, Philippines, with operations spanning multiple
          segments within the energy sector.
        </p>
        <ul>
          <li>
            Services: Oil and gas exploration, production, and trading, plus
            green energy solutions including solar and wind power development.
          </li>
          <li>
            Market Role: Active in wholesale and retail markets for petroleum
            products including diesel, gasoline, and lubricants, with
            participation in energy trading.
          </li>
          <li>
            Technologies: Uses modern technologies, including AWS and Google
            applications for business processes, and SSL protocols for security.
          </li>
          <li>
            Business Scale: Active company with ongoing energy projects and a
            small dedicated team of employees (around 9 reported).
          </li>
        </ul>
        <p>
          The company focuses on combining traditional and renewable energy
          approaches to meet industrial and local energy demands efficiently.
        </p>
      </div>
    ),
    dealogikal: (
      <div className="about-panel-content">
        <h2>Dealogikal</h2>
        <p className="about-panel-subtitle">Overview</p>
        <p>
          Dealogikal Corporation was an online trading startup based in
          Lapu-Lapu City, Cebu, Philippines. It aimed to streamline the
          procurement of physical commodities by providing a market-centric
          platform where suppliers could compete for orders through automated
          notifications and competitive selection.
        </p>
        <p className="about-panel-subtitle">Core Services and Features</p>
        <ul>
          <li>
            Digital Competitive Marketplace: End-to-end commodities trading
            where buyers place orders disseminated to multiple suppliers for
            competitive responses via email and SMS notifications.
          </li>
          <li>
            Procurement Automation: Streamlined order placement, supplier
            selection, and pricing optimization for buyers.
          </li>
          <li>
            Supply Chain Insights: Addressed inefficiencies in existing supply
            chains with data-driven improvements.
          </li>
          <li>
            SaaS Capabilities: Positioned within e-commerce, supply chain
            management, and procurement technology, comparable to modern SaaS
            platforms.
          </li>
        </ul>
      </div>
    ),
  }

  return (
    <main className="about">
      <header className="about-topbar">
        <div className="about-brand">
          <div className="about-brand-logo" aria-hidden="true">
            <img src={logoAIsquared} alt="" />
          </div>
          <div className="about-brand-text">
            <span className="about-brand-title">AI²</span>
            <span className="about-brand-subtitle">AI-Assisted Financial System</span>
          </div>
        </div>
        <nav className="about-nav" aria-label="Primary">
          <Link to="/home">Home</Link>
          <Link to="/about">About</Link>
          <a href="#">Solutions</a>
        </nav>
        <div className="about-actions"></div>
      </header>

      <section className="about-shell">
        <div className="about-tabs">
          <button
            type="button"
            className={activeTab === 'aero' ? 'active' : ''}
            onClick={() => setActiveTab('aero')}
          >
            Aero-Knottical
          </button>
          <button
            type="button"
            className={activeTab === 'knottical' ? 'active' : ''}
            onClick={() => setActiveTab('knottical')}
          >
            Knottical
          </button>
          <button
            type="button"
            className={activeTab === 'dealogikal' ? 'active' : ''}
            onClick={() => setActiveTab('dealogikal')}
          >
            Dealogikal
          </button>
        </div>
        <div className="about-panel">{contentMap[activeTab]}</div>
      </section>
    </main>
  )
}

export default AboutPage
