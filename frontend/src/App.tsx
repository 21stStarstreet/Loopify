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
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'map', label: 'Map' },
  { id: 'browse', label: 'Browse materials' },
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
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Loop<span className="text-emerald-600">ify</span>
            </h1>
            <p className="text-xs text-slate-500">
              Turning one business's waste into another's raw material.
            </p>
          </div>
          <nav className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  tab === t.id
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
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
