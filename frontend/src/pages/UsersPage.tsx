import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { signOut } from '../lib/auth-client'
import CreateAgentModal, { type CreateForm } from './CreateAgentModal'
import EditAgentModal, { type EditForm } from './EditAgentModal'

interface User {
  id: string
  name: string
  email: string
  role: string
  createdAt: string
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

function PencilIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  )
}

export default function UsersPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [createError, setCreateError] = useState('')
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [editError, setEditError] = useState('')

  const { data: users, isLoading, isError } = useQuery({
    queryKey: ['users'],
    queryFn: fetchUsers,
  })

  const createUser = useMutation({
    mutationFn: (body: CreateForm) => api.post<User>('/users', body).then(r => r.data),
    onSuccess: (newUser) => {
      qc.setQueryData<User[]>(['users'], prev => [newUser, ...(prev ?? [])])
      setShowCreate(false)
    },
    onError: (err) => {
      const msg = axios.isAxiosError(err) ? err.response?.data?.error : null
      setCreateError(msg ?? 'Failed to create user')
    },
  })

  const updateUser = useMutation({
    mutationFn: ({ id, data }: { id: string; data: EditForm }) => {
      const body = {
        name: data.name,
        email: data.email,
        ...(data.password ? { password: data.password } : {}),
      }
      return api.patch<User>(`/users/${id}`, body).then(r => r.data)
    },
    onSuccess: (updated) => {
      qc.setQueryData<User[]>(['users'], prev =>
        (prev ?? []).map(u => u.id === updated.id ? updated : u)
      )
      setEditingUser(null)
    },
    onError: (err) => {
      const msg = axios.isAxiosError(err) ? err.response?.data?.error : null
      setEditError(msg ?? 'Failed to update user')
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

  function openCreate() {
    setCreateError('')
    setShowCreate(true)
  }

  function closeCreate() {
    setCreateError('')
    setShowCreate(false)
  }

  function openEdit(user: User) {
    setEditError('')
    setEditingUser(user)
  }

  function closeEdit() {
    setEditError('')
    setEditingUser(null)
  }

  return (
    <div className="page">
      <nav className="navbar">
        <span className="nav-brand">Helpdesk</span>
        <div className="nav-user">
          <a href="/dashboard" className="nav-link">Dashboard</a>
          <a href="/tickets" className="nav-link">Tickets</a>
          <button className="btn-outline" onClick={handleSignOut}>Sign out</button>
        </div>
      </nav>

      <main className="main-content">
        <div className="page-header">
          <h1>Users</h1>
          <button className="btn-primary" onClick={openCreate}>+ New Agent</button>
        </div>

        {showCreate && (
          <CreateAgentModal
            onClose={closeCreate}
            onSubmit={(data) => createUser.mutate(data)}
            serverError={createError}
            isPending={createUser.isPending}
          />
        )}

        {editingUser && (
          <EditAgentModal
            user={editingUser}
            onClose={closeEdit}
            onSubmit={(data) => updateUser.mutate({ id: editingUser.id, data })}
            serverError={editError}
            isPending={updateUser.isPending}
          />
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
                      <div className="row-actions">
                        <button
                          className="btn-icon-sm"
                          title="Edit"
                          onClick={() => openEdit(user)}
                        >
                          <PencilIcon />
                        </button>
                        {user.role !== 'admin' && (
                          <button
                            className="btn-danger-sm"
                            disabled={deleteUser.isPending}
                            onClick={() => { if (confirm('Delete this agent?')) deleteUser.mutate(user.id) }}
                          >
                            Delete
                          </button>
                        )}
                      </div>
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
