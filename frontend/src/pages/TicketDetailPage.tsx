import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import NavBar from '../components/NavBar'
import api from '../lib/api'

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

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()

  const { data: ticket, isLoading, isError } = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => api.get<TicketDetail>(`/tickets/${id}`).then(r => r.data),
    enabled: !!id,
  })

  const { data: agents = [], isLoading: agentsLoading, isError: agentsError } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.get<Agent[]>('/users/agents').then(r => r.data),
  })

  const [replyBody, setReplyBody] = useState('')
  const [summary, setSummary] = useState<string | null>(null)

  // Clear stale summary whenever the ticket is updated (new reply, status/category change, etc.)
  useEffect(() => {
    setSummary(null)
  }, [ticket?.updatedAt])

  // When ticket loads without a category, poll once after a delay so the
  // backend's fire-and-forget Gemma classification has time to finish.
  useEffect(() => {
    if (!ticket || ticket.category !== null) return;
    const timer = setTimeout(
      () => queryClient.invalidateQueries({ queryKey: ['ticket', id] }),
      8000
    );
    return () => clearTimeout(timer);
  }, [ticket?.id, ticket?.category, queryClient, id])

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

  const summarizeTicket = useMutation({
    mutationFn: () =>
      api.post<{ summary: string }>('/ai/summarize-ticket', {
        ticketSubject: ticket!.subject,
        ticketBody: ticket!.body,
        senderName: ticket!.senderName,
        messages: ticket!.messages.map(m => ({
          author: m.author?.name ?? m.fromEmail,
          body: m.body,
          sentByAgent: m.sentByAgent,
        })),
      }).then(r => r.data.summary),
    onSuccess: (text) => setSummary(text),
  })

  const polishReply = useMutation({
    mutationFn: (body: string) =>
      api.post<{ body: string }>('/ai/polish-reply', {
        body,
        customerName: ticket!.senderName ?? ticket!.senderEmail,
        ticketSubject: ticket!.subject,
        ticketBody: ticket!.body,
        previousReplies: ticket!.messages.map(m => ({
          author: m.author?.name ?? m.fromEmail,
          body: m.body,
        })),
      }).then(r => r.data.body),
    onSuccess: (polished) => setReplyBody(polished),
  })

  return (
    <div className="page">
      <NavBar />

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

                {/* Summarize section */}
                <div className="summary-section">
                  <button
                    className="btn-outline btn-summarize"
                    disabled={summarizeTicket.isPending}
                    onClick={() => summarizeTicket.mutate()}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.582a.5.5 0 0 1 0 .963L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>
                      <path d="M20 3v4"/><path d="M22 5h-4"/>
                      <path d="M4 17v2"/><path d="M5 18H3"/>
                    </svg>
                    {summarizeTicket.isPending ? 'Summarizing…' : summary ? 'Re-summarize' : 'Summarize'}
                  </button>
                  {summarizeTicket.isError && (
                    <p className="error" style={{ fontSize: '0.85rem' }}>
                      Failed to summarize. Make sure Ollama is running.
                    </p>
                  )}
                  {summary && (
                    <div className="summary-card">
                      <span className="summary-card-label">AI Summary</span>
                      <p className="summary-card-body">{summary}</p>
                    </div>
                  )}
                </div>

                {/* Reply form */}
                <div className="reply-form">
                  <h2 className="ticket-messages-heading">Add a Reply</h2>
                  <textarea
                    className="reply-textarea"
                    placeholder="Type your reply..."
                    value={replyBody}
                    onChange={e => setReplyBody(e.target.value)}
                    rows={4}
                    disabled={sendReply.isPending || polishReply.isPending}
                  />
                  {sendReply.isError && (
                    <p className="error" style={{ fontSize: '0.85rem', marginTop: '0.4rem' }}>
                      Failed to send reply.
                    </p>
                  )}
                  {polishReply.isError && (
                    <p className="error" style={{ fontSize: '0.85rem', marginTop: '0.4rem' }}>
                      Failed to polish reply. Make sure Ollama is running.
                    </p>
                  )}
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
                    <button
                      className="btn-outline"
                      disabled={!replyBody.trim() || polishReply.isPending || sendReply.isPending}
                      onClick={() => polishReply.mutate(replyBody.trim())}
                    >
                      {polishReply.isPending ? 'Polishing…' : 'Polish'}
                    </button>
                    <button
                      className="btn-primary"
                      disabled={!replyBody.trim() || sendReply.isPending || polishReply.isPending}
                      onClick={() => sendReply.mutate(replyBody.trim())}
                    >
                      {sendReply.isPending ? 'Sending…' : 'Send Reply'}
                    </button>
                  </div>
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
                {agentsError ? (
                  <p className="error" style={{ fontSize: '0.8rem' }}>Could not load agents</p>
                ) : (
                  <select
                    className="assign-select"
                    value={ticket.assignedTo?.id ?? ''}
                    disabled={patchTicket.isPending || agentsLoading}
                    onChange={e => patchTicket.mutate({ assignedToId: e.target.value || null })}
                  >
                    <option value="">Unassigned</option>
                    {/* If assigned to a deleted/inactive user not in the active agents list, show a fallback */}
                    {ticket.assignedTo && !agents.some(a => a.id === ticket.assignedTo!.id) && (
                      <option value={ticket.assignedTo.id} disabled>
                        {ticket.assignedTo.name} (inactive)
                      </option>
                    )}
                    {agents.map(agent => (
                      <option key={agent.id} value={agent.id}>{agent.name}</option>
                    ))}
                  </select>
                )}
              </div>
              {patchTicket.isError && (
                <p className="error" style={{ fontSize: '0.8rem' }}>
                  {axios.isAxiosError(patchTicket.error)
                    ? (patchTicket.error.response?.data?.error ?? 'Failed to save')
                    : 'Failed to save'}
                </p>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  )
}
