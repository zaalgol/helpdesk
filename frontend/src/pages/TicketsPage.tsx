import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from '@tanstack/react-table'
import { useSession, signOut } from '../lib/auth-client'
import type { SessionUser } from '../lib/auth-client'
import axios from 'axios'

const SORTABLE_COLUMNS = ['id', 'subject', 'senderEmail', 'status', 'category', 'createdAt'] as const
type SortableColumn = typeof SORTABLE_COLUMNS[number]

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
    cell: info => `#${info.getValue()}`,
  },
  {
    accessorKey: 'subject',
    header: 'Subject',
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

export default function TicketsPage() {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const isAdmin = (session?.user as SessionUser)?.role === 'admin'

  const [sorting, setSorting] = useState<SortingState>([{ id: 'createdAt', desc: true }])

  const sortBy = sorting[0]?.id ?? 'createdAt'
  const sortDir = sorting[0]?.desc === false ? 'asc' : 'desc'

  const { data: tickets = [], isLoading, isError } = useQuery({
    queryKey: ['tickets', sortBy, sortDir],
    queryFn: () =>
      api.get<Ticket[]>(`/tickets?sortBy=${sortBy}&sortDir=${sortDir}`).then(r => r.data),
  })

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

  return (
    <div className="page">
      <nav className="navbar">
        <span className="nav-brand">Helpdesk</span>
        <div className="nav-user">
          <a href="/" className="nav-link">Dashboard</a>
          {isAdmin && <a href="/users" className="nav-link">Users</a>}
          <button className="btn-outline" onClick={handleSignOut}>Sign out</button>
        </div>
      </nav>

      <main className="main-content">
        <div className="page-header">
          <h1>Tickets</h1>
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
      </main>
    </div>
  )
}
