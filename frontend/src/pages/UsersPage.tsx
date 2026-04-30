import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { signOut } from '../lib/auth-client'

interface User {
  id: string
  name: string
  email: string
  role: string
  createdAt: string
}

interface CreateForm {
  name: string
  email: string
  password: string
}

const api = axios.create({ baseURL: '/api', withCredentials: true })

function fetchUsers(): Promise<User[]> {
  return api.get<User[]>('/users').then(r => r.data)
}

function SkeletonRow() {
  return (
    <tr>
      {Array.from({ length: 5 }).map((_, i) => (
        <td key={i}><div className="skeleton" /></td>
      ))}
    </tr>
  )
}

export default function UsersPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<CreateForm>({ name: '', email: '', password: '' })
  const [formError, setFormError] = useState('')

  const { data: users, isLoading, isError } = useQuery({
    queryKey: ['users'],
    queryFn: fetchUsers,
  })

  const createUser = useMutation({
    mutationFn: (body: CreateForm) => api.post<User>('/users', body).then(r => r.data),
    onSuccess: (newUser) => {
      qc.setQueryData<User[]>(['users'], prev => [newUser, ...(prev ?? [])])
      setForm({ name: '', email: '', password: '' })
      setShowForm(false)
    },
    onError: (err) => {
      const msg = axios.isAxiosError(err) ? err.response?.data?.error : null
      setFormError(msg ?? 'Failed to create user')
    },
  })

  const deleteUser = useMutation({
    mutationFn: (id: string) => api.delete(`/users/${id}`),
    onSuccess: (_data, id) => {
      qc.setQueryData<User[]>(['users'], prev => (prev ?? []).filter(u => u.id !== id))
    },
    onError: (err) => {
      const msg = axios.isAxiosError(err) ? err.response?.data?.error : null
      alert(msg ?? 'Failed to delete user')
    },
  })

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError('')
    createUser.mutate(form)
  }

  return (
    <div className="page">
      <nav className="navbar">
        <span className="nav-brand">Helpdesk</span>
        <div className="nav-user">
          <a href="/" className="nav-link">Dashboard</a>
          <button className="btn-outline" onClick={handleSignOut}>Sign out</button>
        </div>
      </nav>

      <main className="main-content">
        <div className="page-header">
          <h1>Users</h1>
          <button className="btn-primary" onClick={() => { setShowForm(true); setFormError('') }}>
            + New Agent
          </button>
        </div>

        {showForm && (
          <div className="modal-backdrop">
            <div className="modal">
              <h2>Create Agent</h2>
              <form onSubmit={handleSubmit} className="form">
                <label>
                  Name
                  <input
                    type="text"
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    required
                    autoFocus
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    value={form.email}
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    required
                    minLength={8}
                  />
                </label>
                {formError && <p className="error">{formError}</p>}
                <div className="form-actions">
                  <button type="button" className="btn-outline" onClick={() => setShowForm(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={createUser.isPending}>
                    {createUser.isPending ? 'Creating…' : 'Create'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {isError && <p className="error">Could not load users.</p>}

        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Created</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)
              : (users ?? []).map(user => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td><span className={`badge badge-${user.role}`}>{user.role}</span></td>
                    <td>{new Date(user.createdAt).toLocaleDateString()}</td>
                    <td>
                      {user.role !== 'admin' && (
                        <button
                          className="btn-danger-sm"
                          disabled={deleteUser.isPending}
                          onClick={() => { if (confirm('Delete this agent?')) deleteUser.mutate(user.id) }}
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))
            }
          </tbody>
        </table>
      </main>
    </div>
  )
}
