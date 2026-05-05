import { NavLink, useNavigate } from 'react-router-dom'
import { useSession, signOut } from '../lib/auth-client'
import type { SessionUser } from '../lib/auth-client'

export default function NavBar() {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const isAdmin = (session?.user as SessionUser)?.role === 'admin'
  const userName = session?.user?.name

  async function handleSignOut() {
    try {
      await signOut()
    } catch {
      // ignore sign-out errors — session cookie will expire naturally
    }
    navigate('/login')
  }

  return (
    <nav className="navbar">
      <div className="nav-left">
        <span className="nav-brand">
          <span className="nav-logo-mark">H</span>
          <span className="nav-brand-name">Helpdesk</span>
        </span>
        <NavLink to="/dashboard" className="nav-link">Dashboard</NavLink>
        <NavLink to="/tickets" className="nav-link">Tickets</NavLink>
        {isAdmin && <NavLink to="/users" className="nav-link">Users</NavLink>}
      </div>
      <div className="nav-user">
        {userName && <span className="nav-name">{userName}</span>}
        <button className="btn-nav" onClick={handleSignOut}>↪ Sign out</button>
      </div>
    </nav>
  )
}
