// Typed client for the Loopify API. Mirrors backend/app/schemas.py.

// Same-origin /api by default (proxied to the backend by the Vite dev
// server); set VITE_API_BASE to call a backend on another origin.
const API_BASE = import.meta.env.VITE_API_BASE ?? '/api'

export type MaterialCategory =
  | 'wood'
  | 'metal'
  | 'textile'
  | 'plastic'
  | 'glass'
  | 'paper_cardboard'
  | 'organic'
  | 'chemical'
  | 'electronic'
  | 'construction_debris'
  | 'other'

export const MATERIAL_CATEGORIES: { value: MaterialCategory; label: string }[] = [
  { value: 'wood', label: 'Wood' },
  { value: 'metal', label: 'Metal' },
  { value: 'textile', label: 'Textile' },
  { value: 'plastic', label: 'Plastic' },
  { value: 'glass', label: 'Glass' },
  { value: 'paper_cardboard', label: 'Paper / Cardboard' },
  { value: 'organic', label: 'Organic' },
  { value: 'chemical', label: 'Chemical' },
  { value: 'electronic', label: 'Electronic' },
  { value: 'construction_debris', label: 'Construction debris' },
  { value: 'other', label: 'Other' },
]

export type MaterialCondition = 'offcut' | 'scrap' | 'surplus_new' | 'used_functional'

export const MATERIAL_CONDITIONS: { value: MaterialCondition; label: string }[] = [
  { value: 'offcut', label: 'Offcut (clean production leftover)' },
  { value: 'scrap', label: 'Scrap (process byproduct)' },
  { value: 'surplus_new', label: 'Surplus / unused stock' },
  { value: 'used_functional', label: 'Used but functional' },
]

export interface Business {
  id: number
  name: string
  sector: string
  city: string
  region?: string | null
  latitude: number
  longitude: number
  contact_email?: string | null
  created_at: string
}

export interface Material {
  id: number
  business_id: number
  category: MaterialCategory
  subcategory?: string | null
  description: string
  quantity_value: number
  quantity_unit: string
  condition: MaterialCondition
  status: string
  created_at: string
}

export interface MaterialNeed {
  id: number
  business_id: number
  category: MaterialCategory
  subcategory?: string | null
  description: string
  quantity_value: number
  quantity_unit: string
  max_distance_km: number
  status: string
  created_at: string
}

export type MatchStatus = 'proposed' | 'accepted' | 'completed' | 'declined'

export interface Match {
  id: number
  material_id: number
  need_id: number
  rule_score: number
  semantic_score: number
  proximity_score: number
  quantity_fit_score: number
  final_score: number
  distance_km: number
  tons_diverted: number
  estimated_transport_cost_usd: number
  estimated_disposal_cost_avoided_usd: number
  estimated_co2e_saved_kg: number
  similarity_backend: string
  quality_note: string | null
  status: MatchStatus
  created_at: string
}

export interface MatchDetail extends Match {
  material: Material
  need: MaterialNeed
  supplier: Business
  consumer: Business
  reasons: string[]
  compliance_note: string | null
}

export type ScreeningCode =
  | 'match'
  | 'weak_fit'
  | 'description_mismatch'
  | 'out_of_range'
  | 'incompatible_category'

export interface ScreeningEntry {
  material: Material
  supplier: Business
  accepted: boolean
  code: ScreeningCode
  reason: string
  distance_km: number | null
  final_score: number | null
  semantic_score: number | null
}

export interface ScreeningReport {
  need_id: number
  screened: number
  proposed: number
  ruled_out: Partial<Record<ScreeningCode, number>>
  entries: ScreeningEntry[]
}

export interface ImpactTotals {
  matches: number
  tons_diverted: number
  co2e_saved_kg: number
  disposal_cost_avoided_usd: number
  transport_cost_usd: number
}

export interface ImpactMethodology {
  formula: string
  transport: { emissions_kg_co2e_per_ton_km: number; cost_usd_per_ton_km: number; source: string }
  avoided_emissions: { factors_kg_co2e_per_ton: Record<string, number>; source: string }
  disposal_cost: { usd_per_ton: Record<string, number>; source: string }
  unit_conversion: { tons_per_unit: Record<string, number>; note: string }
  success_metrics: string[]
  limitations: string[]
}

export interface ImpactSummary {
  candidate_matches: number
  needs_posted: number
  needs_filled: number
  median_committed_distance_km: number | null
  potential: ImpactTotals
  committed: ImpactTotals
  realized: ImpactTotals
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (res.status === 502 || res.status === 504) {
    // The dev server's /api proxy answers 502 when nothing listens on the backend port.
    throw new Error('the backend is not reachable')
  }
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`${res.status} ${res.statusText}: ${body}`)
  }
  return res.json() as Promise<T>
}

function query(params: Record<string, string | number | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
  return parts.length ? `?${parts.join('&')}` : ''
}

export const api = {
  listBusinesses: () => request<Business[]>('/businesses/'),
  createBusiness: (payload: Omit<Business, 'id' | 'created_at'>) =>
    request<Business>('/businesses/', { method: 'POST', body: JSON.stringify(payload) }),

  listMaterials: (filters?: { business_id?: number; category?: string; status?: string; q?: string }) =>
    request<Material[]>(`/materials/${query(filters ?? {})}`),
  createMaterial: (payload: Omit<Material, 'id' | 'created_at' | 'status'>) =>
    request<Material>('/materials/', { method: 'POST', body: JSON.stringify(payload) }),
  findNeedsForMaterial: (materialId: number) =>
    request<Match[]>(`/materials/${materialId}/find-matches`, { method: 'POST' }),

  listNeeds: (filters?: { business_id?: number; status?: string }) =>
    request<MaterialNeed[]>(`/needs/${query(filters ?? {})}`),
  createNeed: (payload: Omit<MaterialNeed, 'id' | 'created_at' | 'status'>) =>
    request<MaterialNeed>('/needs/', { method: 'POST', body: JSON.stringify(payload) }),
  screening: (needId: number) => request<ScreeningReport>(`/needs/${needId}/screening`),
  findMatches: (needId: number) =>
    request<Match[]>(`/needs/${needId}/find-matches`, { method: 'POST' }),

  listMatches: (filters?: { need_id?: number; material_id?: number; status?: string }) =>
    request<MatchDetail[]>(`/matches/${query(filters ?? {})}`),
  updateMatchStatus: (matchId: number, status: MatchStatus) =>
    request<MatchDetail>(`/matches/${matchId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  impactSummary: () => request<ImpactSummary>('/matches/summary/impact'),
  methodology: () => request<ImpactMethodology>('/matches/summary/methodology'),
}
