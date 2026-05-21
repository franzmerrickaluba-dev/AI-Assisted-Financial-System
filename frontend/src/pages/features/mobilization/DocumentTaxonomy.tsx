import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './mobilization.css'

interface TaxonomyItem {
  id: number
  category: string
  description: string
  naming_convention: string
}

export default function DocumentTaxonomy() {
  const [taxonomy, setTaxonomy] = useState<TaxonomyItem[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    fetch('http://localhost:8000/api/taxonomy')
      .then(res => res.json())
      .then(data => {
        setTaxonomy(data.taxonomy)
        setLoading(false)
      })
  }, [])

  const TaxonomyIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7V4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3" />
      <path d="M9 2l4.8 20" />
      <path d="M15 2l-4.8 20" />
      <path d="M4 17v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  )

  const TagIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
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
        <h1>Document Taxonomy</h1>
        <p>The official standard for identifying, naming, and classifying all financial documents across the organization.</p>
      </header>

      <div className="mobilization-content">
        {loading ? (
          <div className="loading-state">
            <div className="spinner"></div>
            Loading taxonomy standards...
          </div>
        ) : (
          <div className="taxonomy-grid">
            {taxonomy.map(item => (
              <div key={item.id} className="taxonomy-card">
                <div className="taxonomy-badge">
                  {item.category}
                  <TaxonomyIcon />
                </div>
                <div className="taxonomy-body">
                  <p className="taxonomy-desc">{item.description}</p>
                  <div className="taxonomy-naming">
                    <label>
                      <TagIcon /> NAMING CONVENTION
                    </label>
                    <code>{item.naming_convention}</code>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
