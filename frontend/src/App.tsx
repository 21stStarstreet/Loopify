import { useEffect, useState } from 'react'
import { api, type Business } from './api'
import Dashboard from './components/Dashboard'
import MaterialForm from './components/MaterialForm'
import NeedForm from './components/NeedForm'
import MaterialsBrowser from './components/MaterialsBrowser'
import BusinessView from './components/BusinessView'
import MapView from './components/MapView'

type Tab = 'dashboard' | 'map' | 'browse' | 'material' | 'need' | 'business'

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Overview' },
  { id: 'map', label: 'Map' },
  { id: 'browse', label: 'Available materials' },
  { id: 'material', label: 'List material' },
  { id: 'need', label: 'Post a need' },
  { id: 'business', label: 'My business' },
]

function App() {
  const [tab, setTab] = useState<Tab>('dashboard')
  const [businesses, setBusinesses] = useState<Business[]>([])

  useEffect(() => {
    api.listBusinesses().then(setBusinesses).catch(() => setBusinesses([]))
  }, [])

  function handleBusinessCreated(b: Business) {
    setBusinesses((prev) => [...prev, b])
  }

  return (
    <div className="min-h-screen">
      <header className="bg-ink text-paper">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pt-5">
            <h1 className="font-display text-[34px] font-bold leading-none tracking-tight text-copper-wash">
              L<span className="text-copper">oo</span>pify
            </h1>
            <p className="text-sm text-copper-light">
              Surplus from one workshop, raw material for the next. Malatya region.
            </p>
          </div>
          <nav className="mt-4 flex flex-wrap gap-x-6" aria-label="Sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={`border-b-[3px] pb-2 pt-1 text-[15px] font-semibold transition-colors ${
                  tab === t.id
                    ? 'border-copper text-copper-wash'
                    : 'border-transparent text-copper-wash/60 hover:text-copper-wash'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'map' && <MapView businesses={businesses} />}
        {tab === 'browse' && <MaterialsBrowser businesses={businesses} />}
        {tab === 'material' && (
          <MaterialForm
            businesses={businesses}
            onBusinessCreated={handleBusinessCreated}
            onCreated={() => {}}
          />
        )}
        {tab === 'need' && <NeedForm businesses={businesses} onBusinessCreated={handleBusinessCreated} />}
        {tab === 'business' && <BusinessView businesses={businesses} />}
      </main>
    </div>
  )
}

export default App
