import { useState, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSession, signOut } from '../lib/auth-client'
import type { SessionUser } from '../lib/auth-client'
import axios from 'axios'

interface Message {
  id: string
  body: string
  fromEmail: string
  sentByAgent: boolean
  createdAt: string
  author: { id: string; name: string; role: string } | null
}

interface TicketDetail {
  id: number
  subject: string
  senderEmail: string
  senderName: string | null
  status: 'OPEN' | 'RESOLVED' | 'CLOSED'
  category: 'GENERAL_QUESTION' | 'TECHNICAL_QUESTION' | 'REFUND_REQUEST' | null
  body: string
  createdAt: string
  updatedAt: string
  assignedTo: { id: string; name: string } | null
  messages: Message[]
}

interface Agent {
  id: string
  name: string
}

const api = axios.create({ baseURL: '/api', withCredentials: true })

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: session } = useSession()
  const isAdmin = (session?.user as SessionUser)?.role === 'admin'
  const userName = session?.user?.name

  const { data: ticket, isLoading, isError } = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => api.get<TicketDetail>(`/tickets/${id}`).then(r => r.data),
    enabled: !!id,
  })

  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.get<Agent[]>('/users/agents').then(r => r.data),
  })

  const [replyBody, setReplyBody] = useState('')

  const patchTicket = useMutation({
    mutationFn: (data: { assignedToId?: string | null; status?: string; category?: string | null }) =>
      api.patch(`/tickets/${id}`, data).then(r => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ticket', id] }),
  })

  const sendReply = useMutation({
    mutationFn: (body: string) =>
      api.post(`/tickets/${id}/messages`, { body }).then(r => r.data),
    onSuccess: () => {
      setReplyBody('')
      queryClient.invalidateQueries({ queryKey: ['ticket', id] })
    },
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
          <a href="/tickets" className="nav-link">Tickets</a>
          {isAdmin && <a href="/users" className="nav-link">Users</a>}
        </div>
        <div className="nav-user">
          {userName && <span className="nav-name">{userName}</span>}
          <button className="btn-outline" onClick={handleSignOut}>Sign out</button>
        </div>
      </nav>

      <main className="main-content">
        <Link to="/tickets" className="back-link">← Back to tickets</Link>

        {isLoading && (
          <div style={{ marginTop: '1.5rem' }}>
            <div className="skeleton" style={{ height: '1.75rem', width: '50%', marginBottom: '0.75rem' }} />
            <div className="skeleton" style={{ height: '1rem', width: '35%', marginBottom: '0.4rem' }} />
            <div className="skeleton" style={{ height: '1rem', width: '25%' }} />
          </div>
        )}

        {isError && <p className="error" style={{ marginTop: '1rem' }}>Could not load ticket.</p>}

        {ticket && (
          <div className="ticket-layout">
            {/* ── Left: subject + meta + message thread ── */}
            <div className="ticket-main">
              <h1 className="ticket-detail-subject">{ticket.subject}</h1>
              <div className="ticket-inline-meta">
                <p>
                  <span className="inline-meta-label">From:</span>{' '}
                  {ticket.senderName
                    ? `${ticket.senderName} (${ticket.senderEmail})`
                    : ticket.senderEmail}
                </p>
                <p><span className="inline-meta-label">Created:</span> {new Date(ticket.createdAt).toLocaleString()}</p>
                <p><span className="inline-meta-label">Updated:</span> {new Date(ticket.updatedAt).toLocaleString()}</p>
              </div>

              {/* Original message card */}
              <div className="message-card">
                <div className="message-card-header">
                  <span className="message-card-title">Message</span>
                  {ticket.senderName && (
                    <span className="message-card-from">From {ticket.senderName}</span>
                  )}
                </div>
                <p className="message-card-body">{ticket.body}</p>
              </div>

              {/* Replies */}
              <div className="ticket-messages">
                <h2 className="ticket-messages-heading">Replies</h2>

                {ticket.messages.length === 0 && (
                  <p className="no-replies">No replies yet.</p>
                )}

                {ticket.messages.map(msg => (
                  <div key={msg.id} className="message-card">
                    <div className="message-card-header">
                      <span className="message-card-title">
                        {msg.author?.name ?? msg.fromEmail}
                      </span>
                      <span className="message-card-from">
                        {msg.author?.role === 'agent' || msg.author?.role === 'admin'
                          ? `${msg.author.role.charAt(0).toUpperCase() + msg.author.role.slice(1)} · `
                          : ''}
                        {new Date(msg.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="message-card-body">{msg.body}</p>
                  </div>
                ))}

                {/* Reply form */}
                <div className="reply-form">
                  <h2 className="ticket-messages-heading">Add a Reply</h2>
                  <textarea
                    className="reply-textarea"
                    placeholder="Type your reply..."
                    value={replyBody}
                    onChange={e => setReplyBody(e.target.value)}
                    rows={4}
                    disabled={sendReply.isPending}
                  />
                  {sendReply.isError && (
                    <p className="error" style={{ fontSize: '0.85rem', marginTop: '0.4rem' }}>
                      Failed to send reply.
                    </p>
                  )}
                  <button
                    className="btn-primary"
                    style={{ marginTop: '0.75rem' }}
                    disabled={!replyBody.trim() || sendReply.isPending}
                    onClick={() => sendReply.mutate(replyBody.trim())}
                  >
                    {sendReply.isPending ? 'Sending…' : 'Send Reply'}
                  </button>
                </div>
              </div>
            </div>

            {/* ── Right: actions ── */}
            <aside className="ticket-sidebar">
              <div className="sidebar-field">
                <label className="sidebar-label">Status</label>
                <select
                  className="assign-select"
                  value={ticket.status}
                  disabled={patchTicket.isPending}
                  onChange={e => patchTicket.mutate({ status: e.target.value })}
                >
                  <option value="OPEN">Open</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </div>
              <div className="sidebar-field">
                <label className="sidebar-label">Category</label>
                <select
                  className="assign-select"
                  value={ticket.category ?? ''}
                  disabled={patchTicket.isPending}
                  onChange={e => patchTicket.mutate({ category: e.target.value || null })}
                >
                  <option value="">None</option>
                  <option value="GENERAL_QUESTION">General Question</option>
                  <option value="TECHNICAL_QUESTION">Technical Question</option>
                  <option value="REFUND_REQUEST">Refund Request</option>
                </select>
              </div>
              <div className="sidebar-field">
                <label className="sidebar-label">Assigned To</label>
                <select
                  className="assign-select"
                  value={ticket.assignedTo?.id ?? ''}
                  disabled={patchTicket.isPending}
                  onChange={e => patchTicket.mutate({ assignedToId: e.target.value || null })}
                >
                  <option value="">Unassigned</option>
                  {agents.map(agent => (
                    <option key={agent.id} value={agent.id}>{agent.name}</option>
                  ))}
                </select>
              </div>
              {patchTicket.isError && (
                <p className="error" style={{ fontSize: '0.8rem' }}>Failed to save</p>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  )
}
