'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'

import {
  ArrowLeft,
  Search,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'

// TIPOS

type AuditLog = {
  id: string
  entity: string
  action: string
  entityId: string | null
  createdAt: string

  user: {
    name: string
    email: string
  } | null
}

type AuditResponse = {
  logs: AuditLog[]
  total: number
  page: number
  totalPages: number
}

const actionStyles: Record<string, string> = {
  CREATED: 'bg-green-200 text-green-700',

  UPDATED: 'bg-yellow-200 text-yellow-600',

  ROLE_CHANGED: 'bg-yellow-100 text-yellow-600',

  COMPLETED: 'bg-blue-100 text-blue-700',

  TRASHED: 'bg-orange-200 text-orange-700',

  RESTORED: 'bg-purple-200 text-purple-600',

  DELETED: 'bg-red-200 text-red-600',
}

const actionLabels: Record<string, string> = {
  CREATED: 'Creado',
  UPDATED: 'Modificado',
  COMPLETED: 'Finalizado',
  TRASHED: 'Papelera',
  RESTORED: 'Restaurado',
  DELETED: 'Eliminado',
  ROLE_CHANGED: 'Cambio de rol',
}

// COMPONENTE PRINCIPAL

export default function AuditPage() {
  const router = useRouter()

  const {
    data: session,
    status,
  } = useSession()

  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [entity, setEntity] = useState('')
  const [action, setAction] = useState('')

  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  const [error, setError] = useState<string | null>(null)

  // =====================================
  // CARGAR AUDITORÍA
  // =====================================

  useEffect(() => {
    if (status === 'loading') {
      return
    }

    if (status === 'unauthenticated') {
      router.replace('/login')
      return
    }

    if (session?.user?.role !== 'ADMIN') {
      router.replace('/dashboard')
      return
    }

    let cancelled = false

    async function loadLogs() {
      setLoading(true)
      setError(null)

      try {
        const params = new URLSearchParams()

        params.set('page', String(page))

        if (search.trim()) {
          params.set('search', search.trim())
        }

        if (entity) {
          params.set('entity', entity)
        }

        if (action) {
          params.set('action', action)
        }

        const res = await fetch(
          `/api/admin/audit?${params.toString()}`,
          {
            cache: 'no-store',
          }
        )

        if (!res.ok) {
          throw new Error(
            'No fue posible cargar los registros de auditoría.'
          )
        }

        const data: AuditResponse = await res.json()

        if (!cancelled) {
          setLogs(data.logs)
          setTotal(data.total)
          setTotalPages(data.totalPages)
        }

      } catch (error) {
        if (!cancelled) {
          setError(
            error instanceof Error
              ? error.message
              : 'Error desconocido'
          )
        }

      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadLogs()

    return () => {
      cancelled = true
    }

  }, [
    status,
    session?.user?.role,
    router,
    page,
    search,
    entity,
    action,
  ])

  // =====================================
  // VALIDAR SESIÓN
  // =====================================

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">
          Cargando sesión...
        </p>
      </div>
    )
  }

  if (
    status !== 'authenticated' ||
    session?.user?.role !== 'ADMIN'
  ) {
    return null
  }

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <div className="min-h-screen bg-gray-100 p-4 sm:p-6 text-gray-800">

      <div className="max-w-7xl mx-auto">

        {/* ENCABEZADO */}

        <div className="flex items-center gap-4 mb-8">

          <button
            type="button"
            onClick={() => router.push('/')}
            className="p-2 rounded-lg hover:bg-gray-200 transition"
            aria-label="Volver al Dashboard"
          >
            <ArrowLeft size={31} />
          </button>

          <ShieldCheck
            size={30}
            className="text-blue-600 shrink-0"
          />

          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">
              Auditoría del sistema
            </h1>

            <p className="text-gray-500 text-sm mt-1">
              Historial de acciones realizadas en Doc Editor
            </p>
          </div>

        </div>

        {/* FILTROS */}

        <div className="bg-white rounded-xl shadow-sm border p-5 mb-6">

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

            {/* BÚSQUEDA */}

            <div className="relative">

              <Search
                size={18}
                className="absolute left-3 top-3 text-gray-400"
              />

              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Buscar usuario o identificador..."
                className="w-full border rounded-lg pl-10 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
              />

            </div>

            {/* ENTIDAD */}

            <select
              value={entity}
              onChange={(e) => {
                setEntity(e.target.value)
                setPage(1)
              }}
              className="border rounded-lg px-3 py-2 bg-white"
            >
              <option value="">Todas las entidades</option>
              <option value="DOCUMENT">Documentos</option>
              <option value="ROOM">Salas</option>
              <option value="FLOW">Flows</option>
              <option value="USER">Usuarios</option>
            </select>

            {/* ACCIÓN */}

            <select
              value={action}
              onChange={(e) => {
                setAction(e.target.value)
                setPage(1)
              }}
              className="border rounded-lg px-3 py-2 bg-white"
            >
              <option value="">Todas las acciones</option>
              <option value="CREATED">Creación</option>
              <option value="UPDATED">Modificación</option>
              <option value="COMPLETED">Finalización</option>
              <option value="TRASHED">Enviado a papelera</option>
              <option value="RESTORED">Restauración</option>
              <option value="DELETED">Eliminación definitiva</option>
              <option value="ROLE_CHANGED">Cambio de rol</option>
            </select>

          </div>

        </div>

        {/* TABLA */}

        <div className="bg-white rounded-xl shadow-sm border overflow-hidden">

          <div className="p-5 border-b flex items-center justify-between gap-4">

            <h2 className="font-semibold">
              Registros históricos
            </h2>

            <span className="text-sm text-gray-500 whitespace-nowrap">
              {total} eventos
            </span>

          </div>

          {loading ? (

            <div className="p-10 text-center text-gray-500">
              Cargando registros...
            </div>

          ) : error ? (

            <div className="p-10 text-center text-red-600">
              {error}
            </div>

          ) : logs.length === 0 ? (

            <div className="p-10 text-center text-gray-500">
              No se encontraron registros.
            </div>

          ) : (

            <div className="overflow-x-auto">

              <table className="w-full text-sm">

                <thead className="bg-gray-50 text-gray-600">

                  <tr>
                    <th className="p-4 text-left">
                      Fecha
                    </th>

                    <th className="p-4 text-left">
                      Usuario
                    </th>

                    <th className="p-4 text-left">
                      Entidad
                    </th>

                    <th className="p-4 text-left">
                      Acción
                    </th>

                    <th className="p-4 text-left">
                      Identificador
                    </th>
                  </tr>

                </thead>

                <tbody>

                  {logs.map((log) => (

                    <tr
                      key={log.id}
                      className="border-t hover:bg-gray-50 transition"
                    >

                      {/* FECHA */}

                      <td className="p-4 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString(
                          'es-CO',
                          {
                            timeZone: 'America/Bogota',
                          }
                        )}
                      </td>

                      {/* USUARIO */}

                      <td className="p-4">

                        <div className="font-medium">
                          {log.user?.name || 'Sistema'}
                        </div>

                        <div className="text-xs text-gray-500">
                          {log.user?.email || ''}
                        </div>

                      </td>

                      {/* ENTIDAD */}

                      <td className="p-4">
                        {log.entity}
                      </td>

                      {/* ACCIÓN */}

                      <td className="p-4">

                        <span
                          className={`
                            inline-flex
                            items-center
                            px-3
                            py-1.5
                            rounded-lg
                            text-xs
                            font-semibold
                            whitespace-nowrap
                            ${actionStyles[log.action] ??
                              'bg-gray-100 text-gray-700'}
                          `}
                        >
                          {actionLabels[log.action] ?? log.action}
                        </span>

                      </td>

                      {/* ID */}

                      <td className="p-4 text-xs break-all">
                        {log.entityId || '—'}
                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          )}

          {/* PAGINACIÓN */}

          <div className="flex justify-between items-center gap-3 p-5 border-t">

            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="flex items-center gap-1 px-3 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronLeft size={18} />
              Anterior
            </button>

            <span className="text-sm text-gray-500 text-center">
              Página {page} de {Math.max(1, totalPages)}
            </span>

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage(p => p + 1)}
              className="flex items-center gap-1 px-3 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-40"
            >
              Siguiente
              <ChevronRight size={18} />
            </button>

          </div>

        </div>

      </div>

    </div>
  )
}