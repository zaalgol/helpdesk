import { useSession } from '../lib/auth-client'
import NavBar from '../components/NavBar'

export default function HomePage() {
  const { data: session } = useSession()

  return (
    <div className="page">
      <NavBar />
      <main className="main-content">
        <h1>Welcome, {session?.user.name}</h1>
        <p>Your dashboard is coming soon.</p>
      </main>
    </div>
  )
}
