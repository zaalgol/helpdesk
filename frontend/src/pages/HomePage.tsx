import { useNavigate } from 'react-router-dom'
import { useSession, signOut } from '../lib/auth-client'

export default function HomePage() {
  const { data: session } = useSession()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="page">
      <nav className="navbar">
        <span className="nav-brand">Helpdesk</span>
        <div className="nav-user">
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
