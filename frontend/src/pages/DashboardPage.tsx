import { useQuery } from '@tanstack/react-query'
import NavBar from '../components/NavBar'
import api from '../lib/api'

interface DashboardStats {
  total: number
  open: number
  aiResolved: number
  aiResolvedPercent: number
  avgResolutionMs: number | null
}

function formatDuration(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  if (ms < 3_600_000) {
    const m = Math.floor(ms / 60_000)
    const s = Math.round((ms % 60_000) / 1000)
    return s > 0 ? `${m}m ${s}s` : `${m}m`
  }
  const h = Math.floor(ms / 3_600_000)
  const m = Math.round((ms % 3_600_000) / 60_000)
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

export default function DashboardPage() {
  const { data: stats, isLoading, isError } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardStats>('/dashboard').then(r => r.data),
    refetchInterval: 30_000,
  })

  return (
    <div className="page">
      <NavBar />

      <main className="main-content">
        <h1 className="dashboard-heading">Dashboard</h1>

        {isLoading && (
          <div className="stats-grid">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="stat-card">
                <div className="stat-card-header">
                  <div className="skeleton" style={{ height: '0.75rem', width: '55%' }} />
                </div>
                <div className="skeleton" style={{ height: '2.25rem', width: '45%', marginTop: '0.25rem' }} />
              </div>
            ))}
          </div>
        )}

        {isError && (
          <p className="error">Could not load dashboard stats.</p>
        )}

        {stats && (
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-card-label">Total Tickets</span>
                <span className="stat-card-icon">⊞</span>
              </div>
              <span className="stat-card-value">{stats.total}</span>
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-card-label">Open Tickets</span>
                <span className="stat-card-icon">◎</span>
              </div>
              <span className="stat-card-value">{stats.open}</span>
              {stats.total > 0 && (
                <span className="stat-card-sub">
                  {Math.round((stats.open / stats.total) * 100)}% of total
                </span>
              )}
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-card-label">Resolved by AI</span>
                <span className="stat-card-icon">⚙</span>
              </div>
              <span className="stat-card-value accent">{stats.aiResolved}</span>
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-card-label">AI Resolution Rate</span>
                <span className="stat-card-icon">↗</span>
              </div>
              <span className="stat-card-value accent">{stats.aiResolvedPercent}%</span>
              <span className="stat-card-sub">of all tickets</span>
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-card-label">Avg Resolution Time</span>
                <span className="stat-card-icon">◷</span>
              </div>
              <span className="stat-card-value">
                {stats.avgResolutionMs !== null ? formatDuration(stats.avgResolutionMs) : '—'}
              </span>
              {stats.avgResolutionMs !== null && (
                <span className="stat-card-sub">across resolved tickets</span>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
