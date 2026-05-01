import { useNavigate } from 'react-router-dom'
import { useSession, signOut } from '../lib/auth-client'
import type { SessionUser } from '../lib/auth-client'

export default function HomePage() {
  const { data: session } = useSession()
  const navigate = useNavigate()
  const isAdmin = (session?.user as SessionUser)?.role === 'admin'

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="page">
      <nav className="navbar">
        <span className="nav-brand">Helpdesk</span>
        <div className="nav-user">
          <a href="/tickets" className="nav-link">Tickets</a>
          {isAdmin && <a href="/users" className="nav-link">Users</a>}
          <span className="nav-name">{session?.user.name}</span>
          <button className="btn-outline" onClick={handleSignOut}>Sign out</button>
        </div>
      </nav>
      <main className="main-content">
        <h1>Welcome, {session?.user.name}</h1>
        <p>Your dashboard is coming soon.</p>
      </main>
    </div>
  )
}
