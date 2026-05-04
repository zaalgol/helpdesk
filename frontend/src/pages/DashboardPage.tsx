import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useSession, signOut } from '../lib/auth-client'
import type { SessionUser } from '../lib/auth-client'
import axios from 'axios'

interface DashboardStats {
  total: number
  open: number
  aiResolved: number
  aiResolvedPercent: number
  avgResolutionMs: number | null
}

const api = axios.create({ baseURL: '/api', withCredentials: true })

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
  const navigate = useNavigate()
  const { data: session } = useSession()
  const isAdmin = (session?.user as SessionUser)?.role === 'admin'
  const userName = session?.user?.name

  const { data: stats, isLoading, isError } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardStats>('/dashboard').then(r => r.data),
    refetchInterval: 30_000,
  })

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="page">
      <nav className="navbar">
        <div className="nav-left">
          <span className="nav-brand">Helpdesk</span>
          <a href="/dashboard" className="nav-link">Dashboard</a>
          <a href="/tickets" className="nav-link">Tickets</a>
          {isAdmin && <a href="/users" className="nav-link">Users</a>}
        </div>
        <div className="nav-user">
          {userName && <span className="nav-name">{userName}</span>}
          <button className="btn-outline" onClick={handleSignOut}>Sign out</button>
        </div>
      </nav>

      <main className="main-content">
        <h1 className="dashboard-heading">Dashboard</h1>

        {isLoading && (
          <div className="stats-grid">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="stat-card">
                <div className="skeleton" style={{ height: '0.75rem', width: '60%' }} />
                <div className="skeleton" style={{ height: '2.5rem', width: '40%', marginTop: '0.5rem' }} />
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
              <span className="stat-card-label">Total Tickets</span>
              <span className="stat-card-value">{stats.total}</span>
            </div>

            <div className="stat-card">
              <span className="stat-card-label">Open Tickets</span>
              <span className="stat-card-value">{stats.open}</span>
              {stats.total > 0 && (
                <span className="stat-card-sub">
                  {Math.round((stats.open / stats.total) * 100)}% of total
                </span>
              )}
            </div>

            <div className="stat-card">
              <span className="stat-card-label">Resolved by AI</span>
              <span className="stat-card-value accent">{stats.aiResolved}</span>
            </div>

            <div className="stat-card">
              <span className="stat-card-label">AI Resolution Rate</span>
              <span className="stat-card-value accent">{stats.aiResolvedPercent}%</span>
              <span className="stat-card-sub">of all tickets</span>
            </div>

            <div className="stat-card">
              <span className="stat-card-label">Avg Resolution Time</span>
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
