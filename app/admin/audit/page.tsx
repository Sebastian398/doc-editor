'use client'

import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useEffect, useRef, useState } from 'react'
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'

import {
  ArrowLeft,
  Search,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Filter,
  RotateCcw,
  ClipboardList,
  Copy,
  Check,
  X,
  CalendarDays,
  ChevronsUpDown,
} from 'lucide-react'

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

// =====================================
// ESTILOS DE ACCIONES
// =====================================

const actionStyles: Record<string, string> = {
  CREATED: 'bg-green-200 text-green-700',
  ROLE_CHANGED: 'bg-yellow-100 text-yellow-600',
  COMPLETED: 'bg-blue-100 text-blue-700',
  TRASHED: 'bg-orange-200 text-orange-700',
  RESTORED: 'bg-purple-200 text-purple-600',
  DELETED: 'bg-red-200 text-red-600',
}

const actionLabels: Record<string, string> = {
  CREATED: 'Creado',
  COMPLETED: 'Finalizado',
  TRASHED: 'Papelera',
  RESTORED: 'Restaurado',
  DELETED: 'Eliminado',
  ROLE_CHANGED: 'Cambio de rol',
}

// =====================================
// ESTILOS DE ENTIDADES
// =====================================

const entityStyles: Record<string, string> = {
  DOCUMENT: 'bg-indigo-100 text-indigo-700',
  ROOM: 'bg-purple-100 text-purple-700',
  FLOW: 'bg-cyan-100 text-cyan-700',
  USER: 'bg-pink-100 text-pink-700',
}

const entityLabels: Record<string, string> = {
  DOCUMENT: 'Documento',
  ROOM: 'Sala',
  FLOW: 'Flow',
  USER: 'Usuario',
}

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

export default function AuditPage() {
  const router = useRouter()
  const { data: session, status } = useSession()

  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [entity, setEntity] = useState('')
  const [action, setAction] = useState('')

  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  const [error, setError] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // =====================================
  // RETRASAR BÚSQUEDA PARA EVITAR
  // SOLICITUDES POR CADA TECLA
  // =====================================

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
    }, 350)

    return () => clearTimeout(timer)
  }, [search])

  // =====================================
  // CARGAR AUDITORÍA
  // =====================================

  useEffect(() => {
    if (status === 'loading') return

    if (status === 'unauthenticated') {
      router.replace('/login')
      return
    }

    if (session?.user?.role !== 'ADMIN') {
      router.replace('/dashboard')
      return
    }

    const controller = new AbortController()

    async function loadLogs() {
      setLoading(true)
      setError(null)

      try {
        const params = new URLSearchParams()

        params.set('page', String(page))

        if (debouncedSearch) {
          params.set('search', debouncedSearch)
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
            signal: controller.signal,
          }
        )

        if (!res.ok) {
          throw new Error(
            'No fue posible cargar los registros de auditoría.'
          )
        }

        const data: AuditResponse = await res.json()

        if (!controller.signal.aborted) {
          setLogs(data.logs)
          setTotal(data.total)
          setTotalPages(data.totalPages)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Error desconocido'
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadLogs()

    return () => controller.abort()
  }, [
    status,
    session?.user?.role,
    router,
    page,
    debouncedSearch,
    entity,
    action,
  ])

  // =====================================
  // LIMPIAR FILTROS
  // =====================================

  function clearFilters() {
    setSearch('')
    setDebouncedSearch('')
    setEntity('')
    setAction('')
    setPage(1)
  }

  // =====================================
  // COPIAR IDENTIFICADOR
  // =====================================

  async function copyId(id: string) {
    try {
      await navigator.clipboard.writeText(id)

      setCopiedId(id)

      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current)
      }

      copyTimeoutRef.current = setTimeout(() => {
        setCopiedId(null)
      }, 2000)
    } catch {
      console.error(
        'No fue posible copiar el identificador.'
      )
    }
  }

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current)
      }
    }
  }, [])

  // =====================================
  // VALIDAR SESIÓN
  // =====================================

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <p className="text-gray-500 font-medium">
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

        <div className="mb-8">
          <div className="flex items-center gap-4">

            <button
              type="button"
              onClick={() => router.push('/')}
              aria-label="Volver"
              className="
                flex items-center justify-center
                w-11 h-11 shrink-0
                rounded-xl
                bg-white
                border border-gray-200
                text-gray-600
                shadow-sm
                hover:bg-blue-50
                hover:text-blue-700
                transition
              "
            >
              <ArrowLeft size={24} />
            </button>

            <div
              className="
                flex items-center justify-center
                w-12 h-12 shrink-0
                rounded-xl
                bg-blue-100
                text-blue-700
              "
            >
              <ShieldCheck size={27} />
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Auditoría del sistema
              </h1>

              <p className="text-sm text-gray-500 mt-1">
                Consulta y seguimiento de actividades en Doc Editor
              </p>
            </div>

          </div>
        </div>

        {/* FILTROS */}

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sm:p-6 mb-6">

          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">

            <div className="flex items-center gap-3">

              <div className="bg-blue-100 text-blue-700 p-2 rounded-lg">
                <Filter size={20} />
              </div>

              <div>
                <h2 className="font-bold text-gray-800">
                  Filtros de búsqueda
                </h2>

                <p className="text-xs text-gray-500 mt-1">
                  Encuentra eventos por usuario, entidad o acción.
                </p>
              </div>

            </div>

            <button
              type="button"
              onClick={clearFilters}
              className="
                inline-flex items-center gap-2
                px-4 py-2
                rounded-lg
                bg-gray-100 text-gray-700
                hover:bg-gray-200
                text-sm font-medium
                transition
              "
            >
              <RotateCcw size={16} />
              Limpiar filtros
            </button>

          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

            {/* BÚSQUEDA */}

            <div>
              <label
                htmlFor="audit-search"
                className="block text-sm font-semibold text-gray-700 mb-2"
              >
                Buscar registros
              </label>

              <div className="relative">

                <Search
                  size={18}
                  className="absolute left-3 top-3 text-gray-400"
                />

                <input
                  id="audit-search"
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Nombre, correo o ID..."
                  className="
                    w-full
                    rounded-xl
                    border border-gray-200
                    bg-gray-50
                    pl-10 pr-10 py-2.5
                    text-sm
                    outline-none
                    focus:bg-white
                    focus:ring-2
                    focus:ring-blue-200
                    focus:border-blue-400
                    transition
                  "
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setPage(1)
                    }}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-3 top-3 text-gray-400 hover:text-gray-700"
                  >
                    <X size={17} />
                  </button>
                )}

              </div>
            </div>

            {/* ENTIDAD */}

            <div>
              <label
                htmlFor="audit-entity"
                className="block text-sm font-semibold text-gray-700 mb-2"
              >
                Tipo de entidad
              </label>

              <Listbox
                value={entity}
                onChange={(value) => {
                  setEntity(value)
                  setPage(1)
                }}
              >
                <div className="relative">

                  <ListboxButton
                    id="audit-entity"
                    className="
                      relative w-full
                      rounded-xl
                      border border-gray-200
                      bg-gray-50
                      px-4 py-2.5
                      text-left text-sm
                      cursor-pointer
                      hover:bg-blue-50
                      focus:outline-none
                      focus:ring-2
                      focus:ring-blue-200
                      transition
                    "
                  >
                    <span>
                      {entity === ''
                        ? 'Todas las entidades'
                        : entityLabels[entity] ?? entity}
                    </span>

                    <ChevronsUpDown
                      size={17}
                      className="absolute right-3 top-3 text-gray-400"
                    />
                  </ListboxButton>

                  <ListboxOptions
                    anchor="bottom start"
                    className="
                      z-50
                      w-[var(--button-width)]
                      rounded-xl
                      border border-gray-200
                      bg-white
                      p-1.5
                      shadow-xl
                      focus:outline-none
                      [--anchor-gap:6px]
                    "
                  >
                    {[
                      { value: '', label: 'Todas las entidades' },
                      { value: 'DOCUMENT', label: 'Documentos' },
                      { value: 'ROOM', label: 'Salas' },
                      { value: 'FLOW', label: 'Flows' },
                      { value: 'USER', label: 'Usuarios' },
                    ].map((option) => (
                      <ListboxOption
                        key={option.value}
                        value={option.value}
                        className="
                          group flex items-center justify-between
                          rounded-lg
                          px-3 py-2.5
                          text-sm
                          text-gray-700
                          cursor-pointer
                          data-[focus]:bg-blue-50
                          data-[focus]:text-blue-700
                          data-[selected]:bg-blue-100
                          data-[selected]:text-blue-700
                          transition
                        "
                      >
                        {option.label}

                        <Check
                          size={16}
                          className="
                            invisible
                            group-data-[selected]:visible
                            text-blue-600
                          "
                        />
                      </ListboxOption>
                    ))}
                  </ListboxOptions>

                </div>
              </Listbox>
            </div>

            {/* ACCIÓN */}

            <div>
              <label
                htmlFor="audit-action"
                className="block text-sm font-semibold text-gray-700 mb-2"
              >
                Tipo de acción
              </label>

              <Listbox
                value={action}
                onChange={(value) => {
                  setAction(value)
                  setPage(1)
                }}
              >
                <div className="relative">

                  <ListboxButton
                    id="audit-action"
                    className="
                      relative w-full
                      rounded-xl
                      border border-gray-200
                      bg-gray-50
                      px-4 py-2.5
                      text-left text-sm
                      cursor-pointer
                      hover:bg-blue-50
                      focus:outline-none
                      focus:ring-2
                      focus:ring-blue-200
                      transition
                    "
                  >
                    <span>
                      {action === ''
                        ? 'Todas las acciones'
                        : actionLabels[action] ?? action}
                    </span>

                    <ChevronsUpDown
                      size={17}
                      className="absolute right-3 top-3 text-gray-400"
                    />
                  </ListboxButton>

                  <ListboxOptions
                    anchor="bottom start"
                    className="
                      z-50
                      w-[var(--button-width)]
                      rounded-xl
                      border border-gray-200
                      bg-white
                      p-1.5
                      shadow-xl
                      focus:outline-none
                      [--anchor-gap:6px]
                    "
                  >
                    {[
                      { value: '', label: 'Todas las acciones' },
                      { value: 'CREATED', label: 'Creación' },
                      { value: 'COMPLETED', label: 'Finalización' },
                      { value: 'TRASHED', label: 'Enviado a papelera' },
                      { value: 'RESTORED', label: 'Restauración' },
                      { value: 'DELETED', label: 'Eliminación definitiva' },
                      { value: 'ROLE_CHANGED', label: 'Cambio de rol' },
                    ].map((option) => (
                      <ListboxOption
                        key={option.value}
                        value={option.value}
                        className="
                          group flex items-center justify-between
                          rounded-lg
                          px-3 py-2.5
                          text-sm
                          text-gray-700
                          cursor-pointer
                          data-[focus]:bg-blue-50
                          data-[focus]:text-blue-700
                          data-[selected]:bg-blue-100
                          data-[selected]:text-blue-700
                          transition
                        "
                      >
                        {option.label}

                        <Check
                          size={16}
                          className="
                            invisible
                            group-data-[selected]:visible
                            text-blue-600
                          "
                        />
                      </ListboxOption>
                    ))}
                  </ListboxOptions>
                </div>
              </Listbox>
            </div>
          </div>
        </div>

        {/* TABLA */}

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">

          {/* CABECERA */}

          <div className="px-5 sm:px-6 py-5 border-b border-gray-100 flex items-center justify-between gap-4">

            <div className="flex items-center gap-3">

              <div className="bg-indigo-100 text-indigo-700 p-2 rounded-lg">
                <ClipboardList size={20} />
              </div>

              <div>
                <h2 className="font-bold text-gray-800">
                  Registros históricos
                </h2>

                <p className="text-xs text-gray-500 mt-1">
                  Actividad registrada en el sistema
                </p>
              </div>

            </div>

            <span className="inline-flex items-center rounded-lg bg-blue-100 text-blue-700 px-3 py-1.5 text-xs font-semibold whitespace-nowrap">
              {total} eventos
            </span>

          </div>

          {/* CONTENIDO */}

          {loading ? (
            <div className="p-12 text-center text-gray-500">
              Cargando registros...
            </div>
          ) : error ? (
            <div className="p-12 text-center text-red-600">
              {error}
            </div>
          ) : logs.length === 0 ? (
            <div className="p-12 text-center text-gray-500">
              <ClipboardList
                size={36}
                className="mx-auto mb-3 text-gray-300"
              />
              No se encontraron registros.
            </div>
          ) : (
            <div className="overflow-x-auto">

              <table className="w-full text-sm">

                <thead className="bg-blue-50 text-stale-500 uppercase text-xs tracking-wide">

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
                      className="
                        border-t border-gray-100
                        even:bg-slate-50/70
                        hover:bg-blue-50/70
                        transition-colors
                      "
                    >

                      {/* FECHA */}

                      <td className="p-4 whitespace-nowrap">

                        <div className="flex items-center gap-2 text-gray-600">

                          <CalendarDays
                            size={16}
                            className="text-blue-400 shrink-0"
                          />

                          <span className="font-medium">
                            {new Date(log.createdAt).toLocaleString(
                              'es-CO',
                              {
                                timeZone: 'America/Bogota',
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              }
                            )}
                          </span>

                        </div>

                      </td>

                      {/* USUARIO */}

                      <td className="p-4">

                        <div className="font-semibold text-gray-800">
                          {log.user?.name || 'Sistema'}
                        </div>

                        <div className="text-xs text-gray-500 mt-1">
                          {log.user?.email || ''}
                        </div>

                      </td>

                      {/* ENTIDAD */}

                      <td className="p-4">

                        <span
                          className={`
                            inline-flex items-center
                            rounded-lg
                            px-3 py-1.5
                            text-xs font-semibold
                            whitespace-nowrap
                            ${entityStyles[log.entity] ??
                              'bg-gray-100 text-gray-700'}
                          `}
                        >
                          {entityLabels[log.entity] ?? log.entity}
                        </span>

                      </td>

                      {/* ACCIÓN */}

                      <td className="p-4">

                        <span
                          className={`
                            inline-flex items-center
                            rounded-lg
                            px-3 py-1.5
                            text-xs font-semibold
                            whitespace-nowrap
                            ${actionStyles[log.action] ??
                              'bg-gray-100 text-gray-700'}
                          `}
                        >
                          {actionLabels[log.action] ?? log.action}
                        </span>

                      </td>

                      {/* IDENTIFICADOR */}

                      <td className="p-4">

                        {log.entityId ? (
                          <div className="flex items-center gap-2 max-w-xs">

                            <code
                              title={log.entityId}
                              className="
                                text-xs
                                text-gray-600
                                bg-gray-100
                                rounded-lg
                                px-3 py-2
                                truncate
                                max-w-[180px]
                              "
                            >
                              {log.entityId}
                            </code>

                            <button
                              type="button"
                              onClick={() => copyId(log.entityId!)}
                              aria-label="Copiar identificador"
                              title="Copiar identificador"
                              className="
                                p-2
                                rounded-lg
                                text-gray-500
                                hover:bg-blue-100
                                hover:text-blue-700
                                transition
                              "
                            >
                              {copiedId === log.entityId ? (
                                <Check
                                  size={16}
                                  className="text-green-600"
                                />
                              ) : (
                                <Copy size={16} />
                              )}
                            </button>

                          </div>
                        ) : (
                          <span className="text-gray-400">
                            —
                          </span>
                        )}

                      </td>

                    </tr>
                  ))}

                </tbody>

              </table>

            </div>
          )}

          {/* PAGINACIÓN */}

          <div className="flex flex-wrap justify-between items-center gap-3 px-5 sm:px-6 py-4 border-t border-gray-100 bg-gray-50/50">

            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="
                inline-flex items-center gap-2
                px-4 py-2
                rounded-xl
                bg-white
                border border-gray-200
                text-gray-700
                text-sm font-semibold
                shadow-sm
                hover:bg-blue-50
                hover:text-blue-700
                disabled:opacity-40
                disabled:cursor-not-allowed
                transition
              "
            >
              <ChevronLeft size={18} />
              Anterior
            </button>

            <span className="text-sm font-medium text-gray-600">
              Página{' '}
              <strong className="text-blue-700">
                {page}
              </strong>
              {' '}de{' '}
              <strong>
                {Math.max(1, totalPages)}
              </strong>
            </span>

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage(p => p + 1)}
              className="
                inline-flex items-center gap-2
                px-4 py-2
                rounded-xl
                bg-white
                border border-gray-200
                text-gray-700
                text-sm font-semibold
                shadow-sm
                hover:bg-blue-50
                hover:text-blue-700
                disabled:opacity-40
                disabled:cursor-not-allowed
                transition
              "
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