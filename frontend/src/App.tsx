import { useEffect, useState } from 'react'

function App() {
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    fetch('http://localhost:3000/health')
      .then((res) => res.json())
      .then((data) => setStatus(data.status))
      .catch(() => setError(true))
  }, [])

  return (
    <div style={{ fontFamily: 'sans-serif', textAlign: 'center', marginTop: '4rem' }}>
      <h1>Helpdesk API</h1>
      {error && <p style={{ color: 'red' }}>Could not reach the backend.</p>}
      {!error && status === null && <p>Checking API...</p>}
      {!error && status && <p style={{ color: 'green' }}>API status: {status}</p>}
    </div>
  )
}

export default App
