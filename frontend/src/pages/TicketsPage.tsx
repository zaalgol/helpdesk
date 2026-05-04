import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { useSession, signOut } from '../lib/auth-client'
import type { SessionUser } from '../lib/auth-client'
import axios from 'axios'

interface Ticket {
  id: number
  subject: string
  senderEmail: string
  senderName: string | null
  status: 'OPEN' | 'RESOLVED' | 'CLOSED'
  category: 'GENERAL_QUESTION' | 'TECHNICAL_QUESTION' | 'REFUND_REQUEST' | null
  createdAt: string
  assignedTo: { id: string; name: string } | null
}

interface TicketsResponse {
  data: Ticket[]
  total: number
  page: number
  pageSize: number
}

const CATEGORY_LABELS: Record<string, string> = {
  GENERAL_QUESTION: 'General Question',
  TECHNICAL_QUESTION: 'Technical Question',
  REFUND_REQUEST: 'Refund Request',
}

const api = axios.create({ baseURL: '/api', withCredentials: true })

const columns: ColumnDef<Ticket>[] = [
  {
    accessorKey: 'id',
    header: '#',
    cell: info => <span className="ticket-id">#{info.getValue() as number}</span>,
  },
  {
    accessorKey: 'subject',
    header: 'Subject',
    cell: ({ row }) => (
      <a href={`/tickets/${row.original.id}`} className="subject-link">
        {row.original.subject}
      </a>
    ),
  },
  {
    accessorKey: 'senderEmail',
    header: 'Sender',
    cell: ({ row }) => (
      <div>
        <div>{row.original.senderName ?? row.original.senderEmail}</div>
        {row.original.senderName && (
          <div className="sender-email">{row.original.senderEmail}</div>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: info => {
      const status = info.getValue() as string
      return (
        <span className={`badge badge-status-${status.toLowerCase()}`}>
          {status.charAt(0) + status.slice(1).toLowerCase()}
        </span>
      )
    },
  },
  {
    accessorKey: 'category',
    header: 'Category',
    cell: info => {
      const cat = info.getValue() as string | null
      return cat ? CATEGORY_LABELS[cat] : <span className="text-muted">—</span>
    },
  },
  {
    accessorKey: 'createdAt',
    header: 'Created',
    cell: info => new Date(info.getValue() as string).toLocaleDateString(),
  },
]

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (!direction) return <span className="sort-icon sort-icon--none">↕</span>
  return <span className="sort-icon">{direction === 'asc' ? '↑' : '↓'}</span>
}

function Pagination({
  page,
  totalPages,
  onPage,
}: {
  page: number
  totalPages: number
  onPage: (p: number) => void
}) {
  if (totalPages <= 1) return null

  // Build page number list: always show first, last, and a window around current
  const pages: (number | 'gap')[] = []
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) {
      pages.push(i)
    } else if (pages[pages.length - 1] !== 'gap') {
      pages.push('gap')
    }
  }

  return (
    <div className="pagination">
      <button
        className="page-btn"
        disabled={page === 1}
        onClick={() => onPage(page - 1)}
      >
        ← Prev
      </button>

      {pages.map((p, i) =>
        p === 'gap' ? (
          <span key={`gap-${i}`} className="page-gap">…</span>
        ) : (
          <button
            key={p}
            className={`page-btn${p === page ? ' page-btn--active' : ''}`}
            onClick={() => onPage(p)}
          >
            {p}
          </button>
        )
      )}

      <button
        className="page-btn"
        disabled={page === totalPages}
        onClick={() => onPage(page + 1)}
      >
        Next →
      </button>
    </div>
  )
}

export default function TicketsPage() {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const isAdmin = (session?.user as SessionUser)?.role === 'admin'

  const [sorting, setSorting] = useState<SortingState>([{ id: 'createdAt', desc: true }])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [page, setPage] = useState(1)

  // Debounce the search input by 300ms
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300)
    return () => clearTimeout(t)
  }, [searchInput])

  // Reset to page 1 whenever filters or search change
  useEffect(() => {
    setPage(1)
  }, [search, statusFilter, categoryFilter, sorting])

  const sortBy = sorting[0]?.id ?? 'createdAt'
  const sortDir = sorting[0]?.desc === false ? 'asc' : 'desc'

  const { data, isLoading, isError } = useQuery({
    queryKey: ['tickets', sortBy, sortDir, search, statusFilter, categoryFilter, page],
    queryFn: () => {
      const params = new URLSearchParams({ sortBy, sortDir, page: String(page) })
      if (search) params.set('search', search)
      if (statusFilter) params.set('status', statusFilter)
      if (categoryFilter) params.set('category', categoryFilter)
      return api.get<TicketsResponse>(`/tickets?${params}`).then(r => r.data)
    },
  })

  const tickets = data?.data ?? []
  const total = data?.total ?? 0
  const pageSize = data?.pageSize ?? 20
  const totalPages = Math.ceil(total / pageSize)
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1
  const lastItem = Math.min(page * pageSize, total)

  const table = useReactTable({
    data: tickets,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
  })

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  function clearFilters() {
    setSearchInput('')
    setSearch('')
    setStatusFilter('')
    setCategoryFilter('')
  }

  return (
    <div className="page">
      <nav className="navbar">
        <span className="nav-brand">Helpdesk</span>
        <div className="nav-user">
          <a href="/dashboard" className="nav-link">Dashboard</a>
          {isAdmin && <a href="/users" className="nav-link">Users</a>}
          <button className="btn-outline" onClick={handleSignOut}>Sign out</button>
        </div>
      </nav>

      <main className="main-content">
        <div className="page-header">
          <h1>Tickets</h1>
        </div>

        {/* Search + Filters */}
        <div className="toolbar">
          <input
            className="search-input"
            type="search"
            placeholder="Search by subject, sender, or #id…"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
          <select
            className="filter-select"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
          <select
            className="filter-select"
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
          >
            <option value="">All categories</option>
            <option value="GENERAL_QUESTION">General Question</option>
            <option value="TECHNICAL_QUESTION">Technical Question</option>
            <option value="REFUND_REQUEST">Refund Request</option>
            <option value="none">Uncategorised</option>
          </select>
          {(search || statusFilter || categoryFilter) && (
            <button className="btn-outline" onClick={clearFilters}>
              Clear
            </button>
          )}
        </div>

        {isError && <p className="error">Could not load tickets.</p>}

        <table className="table">
          <thead>
            {table.getHeaderGroups().map(hg => (
              <tr key={hg.id}>
                {hg.headers.map(header => (
                  <th
                    key={header.id}
                    onClick={header.column.getToggleSortingHandler()}
                    className={header.column.getCanSort() ? 'th-sortable' : ''}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {header.column.getCanSort() && (
                      <SortIcon direction={header.column.getIsSorted()} />
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {columns.map((_, j) => (
                      <td key={j}><div className="skeleton" /></td>
                    ))}
                  </tr>
                ))
              : tickets.length === 0
                ? (
                  <tr>
                    <td colSpan={columns.length} className="empty-state">
                      No tickets found.
                    </td>
                  </tr>
                )
                : table.getRowModel().rows.map(row => (
                    <tr key={row.id}>
                      {row.getVisibleCells().map(cell => (
                        <td key={cell.id}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))
            }
          </tbody>
        </table>

        {/* Footer: count + pagination */}
        {!isLoading && total > 0 && (
          <div className="table-footer">
            <span className="table-count">
              {firstItem}–{lastItem} of {total} ticket{total !== 1 ? 's' : ''}
            </span>
            <Pagination page={page} totalPages={totalPages} onPage={setPage} />
          </div>
        )}
      </main>
    </div>
  )
}
