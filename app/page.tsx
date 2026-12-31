'use client'

import {FileText, ExternalLink, Pencil, Trash2, Search, Trophy, Activity} from 'lucide-react'
import DocumentActivityChart from '@/components/DocumentActivityChart'
import { Download, Menu, X, Copy } from 'lucide-react'
import RoleTutorial from '@/components/RoleTutorial'
import {useSession, signOut,} from 'next-auth/react'
import { socket } from '@/lib/socket-client'
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRef } from 'react'
import Swal from 'sweetalert2'
import Link from 'next/link'

type DocumentType = {
  id: string
  name: string
  fileUrl: string
  createdAt?: string
  totalRooms: number
  completedRooms: number
}

type RoomType = {
  id: string
  link: string

  status:
    | 'not_started'
    | 'pending'
    | 'completed'
    | 'certified'

  isCompleted: boolean
  totalFields: number
  answeredFields: number
}

type DashboardStats = {
  totalDocuments: number

  topDocuments: {
    id: string
    name: string
    roomCount: number
  }[]

  monthlyActivity: {
    day: number
    documents: number
    roomsCreated: number
    roomsCompleted: number
    flows: number
    total: number
  }[]

  period: {
    year: number
    month: number
    timeZone: string
  }
}

const MiniPDFViewer = dynamic(() => import('@/components/PDFViewer'), {
  ssr: false,
})

export default function Home() {
  const {data: session} = useSession()
  const [docs, setDocs] = useState<DocumentType[]>([])
  const [rooms, setRooms] = useState<Record<string, RoomType[]>>({})
  const [roomsLoading, setRoomsLoading] = useState<Record<string, boolean>>({})
  const [roomsError, setRoomsError] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(false)
  const [statusFilter, setStatusFilter] =
  useState<
    'all' |
    'completed' |
    'pending' |
    'not_started'
  >('all')
  const [stats, setStats] =
  useState<DashboardStats>({
    totalDocuments: 0,
    topDocuments: [],
    monthlyActivity: [],
    period: {
      year: 0,
      month: 0,
      timeZone: 'America/Bogota',
    },
  })

  // =====================================
  // TUTORIAL AUTOMÁTICO POR USUARIO
  // =====================================

  useEffect(() => {
    const userId = session?.user?.id

    if (!userId) return

    const storageKey = `doc-editor-tutorial-v1-${userId}`

    const completed = localStorage.getItem(storageKey)

    if (completed !== 'completed') {
      setTutorialOpen(true)
    }
  }, [session?.user?.id])

  
  useEffect(() => {
    async function loadDashboard() {
      try {
        const [docsRes, statsRes] = await Promise.all([
          fetch('/api/documents', {
            cache: 'no-store',
          }),
          fetch('/api/dashboard/stats', {
            cache: 'no-store',
          }),
        ])

        if (!docsRes.ok || !statsRes.ok) {
          throw new Error(
            'No fue posible cargar el Dashboard.'
          )
        }

        const [docsData, statsData] = await Promise.all([
          docsRes.json(),
          statsRes.json(),
        ])

        if (
          !Array.isArray(docsData) ||
          !statsData ||
          !Array.isArray(statsData.topDocuments) ||
          !Array.isArray(statsData.monthlyActivity)
        ) {
          throw new Error(
            'El servidor devolvió información inválida.'
          )
        }

        setDocs(docsData)
        setStats(statsData)

      } catch (error) {
        console.error(
          'ERROR CARGANDO DASHBOARD:',
          error
        )

        Swal.fire({
          icon: 'error',
          title: 'Error al cargar Dashboard',
          text:
            error instanceof Error
              ? error.message
              : 'Ocurrió un error inesperado.',
          confirmButtonColor: '#3b82f6',
        })

      } finally {
        setLoading(false)
      }
    }

    void loadDashboard()
  }, [])

  async function refreshDashboard() {
    try {
      const [docsRes, statsRes] = await Promise.all([
        fetch('/api/documents', {
          cache: 'no-store',
        }),

        fetch('/api/dashboard/stats', {
          cache: 'no-store',
        }),
      ])

      if (!docsRes.ok || !statsRes.ok) {
        throw new Error(
          'No fue posible actualizar el Dashboard.'
        )
      }

      const [docsData, statsData] = await Promise.all([
        docsRes.json(),
        statsRes.json(),
      ])

      if (
        !Array.isArray(docsData) ||
        !statsData ||
        !Array.isArray(statsData.topDocuments) ||
        !Array.isArray(statsData.monthlyActivity)
      ) {
        throw new Error(
          'Respuesta inválida del servidor.'
        )
      }

      setDocs(docsData)
      setStats(statsData)

    } catch (error) {
      console.error(
        'ERROR ACTUALIZANDO DASHBOARD:',
        error
      )
    }
  }

  async function refreshOpenedRooms() {
    const openedDocuments = Object.keys(
      roomsRef.current
    )

    if (openedDocuments.length === 0) return

    await Promise.all(
      openedDocuments.map(async documentId => {
        try {
          const res = await fetch(
            `/api/rooms/${documentId}`,
            {
              cache: 'no-store',
            }
          )

          if (!res.ok) {
            throw new Error(
              `No fue posible actualizar las salas del documento ${documentId}`
            )
          }

          const data = await res.json()

          if (!Array.isArray(data)) {
            throw new Error(
              'Respuesta de salas inválida.'
            )
          }

          setRooms(prev => ({
            ...prev,
            [documentId]: data,
          }))

        } catch (error) {
          console.error(
            'ERROR ACTUALIZANDO SALAS:',
            error
          )
        }
      })
    )
  }

  const roomsRef = useRef(rooms)
  useEffect(() => { roomsRef.current = rooms }, [rooms])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let updating = false

    let pendingDashboard = false
    let pendingRooms = false
    let active = true

    const scheduleUpdate = () => {
      if (timer || updating) return

      timer = setTimeout(async () => {
        timer = null

        if (!active) return

        updating = true

        const updateDashboard = pendingDashboard
        const updateRooms = pendingRooms

        pendingDashboard = false
        pendingRooms = false

        try {
          if (updateDashboard) {
            await refreshDashboard()
          }

          if (updateRooms) {
            await refreshOpenedRooms()
          }
        } finally {
          updating = false

          if (
            active &&
            (pendingDashboard || pendingRooms)
          ) {
            scheduleUpdate()
          }
        }
      }, 350)
    }

    const handleDashboardUpdate = () => {
      pendingDashboard = true
      pendingRooms = true
      scheduleUpdate()
    }

    const handleRoomUpdate = () => {
      pendingRooms = true
      scheduleUpdate()
    }

    socket.on(
      'dashboard-updated',
      handleDashboardUpdate
    )

    socket.on(
      'room-updated',
      handleRoomUpdate
    )

    return () => {
      active = false

      if (timer) {
        clearTimeout(timer)
      }

      socket.off(
        'dashboard-updated',
        handleDashboardUpdate
      )

      socket.off(
        'room-updated',
        handleRoomUpdate
      )
    }
  }, [])

  // VER SALAS
  async function loadRooms(documentId: string) {
    setRoomsLoading(prev => ({ ...prev, [documentId]: true }))
    setRoomsError(prev => ({ ...prev, [documentId]: '' }))

    try {
      const res = await fetch(`/api/rooms/${documentId}`)

      if (!res.ok) {
        throw new Error('Error cargando salas')
      }

      const data = await res.json()

      setRooms(prev => ({
        ...prev,
        [documentId]: data,
      }))

    } catch (error) {
      setRoomsError(prev => ({
        ...prev,
        [documentId]: 'Error cargando salas',
      }))
    } finally {
      setRoomsLoading(prev => ({ ...prev, [documentId]: false }))
    }
  }

  // ELIMINAR
  async function handleDelete(id: string) {

    const result = await Swal.fire({
      title: '¿Estás seguro de eliminar este documento?',

      html: `
        <p class="mb-3">
          Este documento puede contener salas,
          respuestas, firmas y certificados asociados.
        </p>

        <p class="mb-3">
          Se recomienda conservarlo para mantener
          disponible toda su información.
        </p>

        <p class="font-semibold">
          Si continúas, el documento se enviará
          a la papelera y podrás recuperarlo
          durante los próximos 30 días.
        </p>
      `,

      icon: 'warning',
      iconColor: '#f59e0b',

      showCancelButton: true,

      confirmButtonText: 'Eliminar de todas formas',
      cancelButtonText: 'Cancelar',

      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#98a0b1',

      reverseButtons: true,
    })

    if (!result.isConfirmed) return

    try {

      const res = await fetch(
        `/api/documents/${id}`,
        {
          method: 'DELETE',
        }
      )

      const data = await res.json()

      if (!res.ok) {
        throw new Error(
          data.error ||
          'No fue posible enviar el documento a la papelera.'
        )
      }

      setDocs(prev =>
        prev.filter(doc => doc.id !== id)
      )

      await refreshDashboard()

      await Swal.fire({
        title: 'Documento enviado a la papelera',

        text:
          'Documento enviado a la papelera correctamente',

        icon: 'success',
        timer: 2000,
        showConfirmButton: false,
      })

    } catch (error) {

      await Swal.fire({
        title: 'No fue posible eliminar el documento',

        text:
          error instanceof Error
            ? error.message
            : 'Ocurrió un error inesperado.',

        icon: 'error',
        confirmButtonColor: '#3b82f6',
      })

    }
  }
  async function handleDeleteRoom(
  documentId: string,
  room: RoomType
) {
  const isCertified = room.isCompleted

  let confirmed = false

  // SALA CERTIFICADA

  if (isCertified) {
    const result = await Swal.fire({
      icon: 'warning',
      iconColor: '#f59e0b',

      title: 'Mover sala certificada a la papelera',

      html: `
        <p class="mb-3">
          Esta sala contiene información certificada.
        </p>

        <p class="mb-3">
          Sus datos se conservarán temporalmente para
          permitir su recuperación.
        </p>

        <p class="font-semibold mb-3">
          Escribe ELIMINAR para confirmar:
        </p>
      `,

      input: 'text',
      inputPlaceholder: 'ELIMINAR',

      showCancelButton: true,

      confirmButtonText: 'Mover a papelera',
      cancelButtonText: 'Cancelar',

      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#98a0b1',

      allowOutsideClick: false,

      preConfirm: (value) => {

        if (value !== 'ELIMINAR') {

          Swal.showValidationMessage(
            'Texto incorrecto. Debes escribir exactamente ELIMINAR, en mayúsculas y sin espacios.'
          )

          return false
        }

        return true
      },
    })

    confirmed = result.isConfirmed
  }

  // SALA SIN CERTIFICAR
  else {
    const result = await Swal.fire({
      icon: 'warning',
      iconColor: '#f59e0b',

      title: '¿Mover sala a la papelera?',

      text: 'La sala dejará de aparecer en el Dashboard, pero podrás recuperarla desde la papelera.',

      showCancelButton: true,

      confirmButtonText: 'Mover a papelera',
      cancelButtonText: 'Cancelar',

      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#98a0b1',
    })

    confirmed = result.isConfirmed
  }

  if (!confirmed) return

  // SOLICITUD

  try {
    const res = await fetch(
      `/api/room/${room.id}`,
      {
        method: 'DELETE',
      }
    )

    const result = await res.json()

    if (!res.ok) {
      throw new Error(
        result.error ||
        'No fue posible mover la sala a la papelera.'
      )
    }

    setRooms(prev => ({
      ...prev,

      [documentId]:
        (prev[documentId] ?? []).filter(
          item => item.id !== room.id
        ),
    }))

    await refreshDashboard()

    await Swal.fire({
      icon: 'success',
      iconColor: '#22c55e',

      title: 'Sala enviada a la papelera',

      text:
        'Sala enviada a la papelera correctamente',

      timer: 2000,
      showConfirmButton: false,
    })

  } catch (error) {
    await Swal.fire({
      icon: 'error',
      iconColor: '#ef4444',

      title: 'No fue posible eliminar la sala',

      text:
        error instanceof Error
          ? error.message
          : 'Ocurrió un error inesperado.',

      confirmButtonText: 'Entendido',
      confirmButtonColor: '#3b82f6',
    })
  }
}

  async function handleLogout() {

    const result = await Swal.fire({
      title: '¿Cerrar sesión?',
      text: 'Tu sesión actual finalizará.',
      icon: 'question',
      iconColor: '#5284f1',
      showCancelButton: true,
      confirmButtonText: 'Cerrar sesión',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#98a0b1',
    })

    if (!result.isConfirmed) return

    signOut({
      callbackUrl: '/login',
    })

  }

  const filteredDocs = docs.filter(doc =>
    doc.name
      .toLowerCase()
      .includes(
        search.toLowerCase()
      )
  )

  return (
    <div className="min-h-screen bg-gray-100 overflow-x-hidden">

      {/* HEADER */}
      <header className="sticky top-0 z-50 bg-slate-50 border-b border-slate-200">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col gap-4">

          {/* FILA SUPERIOR */}

          <div className="flex items-center justify-between">

            <h1 className="text-xl sm:text-2xl font-semibold text-slate-800">

              Bienvenido {session?.user?.name}

            </h1>

            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="md:hidden text-gray-700"
            >
              {menuOpen ? (
                <X size={28} />
              ) : (
                <Menu size={28} />
              )}
            </button>

          </div>
          {/* DESKTOP */}

          <div className="hidden md:flex items-center gap-4">

            <div className="flex-1">

              <input
                type="text"
                placeholder="Buscar documento..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="
                  w-full
                  bg-slate-50
                  border
                  border-slate-300
                  rounded-xl
                  px-4
                  py-2
                  text-black
                  focus:outline-none
                  focus:ring-2
                  focus:ring-blue-400
                "
              />

            </div>

            <div className="flex items-center gap-1">
              <Link
                href="/upload"
                className="
                  px-4
                  py-2
                  rounded-xl
                  text-blue-500
                  font-medium
                  hover:bg-blue-100
                  transition
                "
              >
                Subir documento
              </Link>

              {session?.user?.role === 'ADMIN' && (
                <>
                  <Link
                    href="/admin/users"
                    className="
                      px-3
                      py-2
                      rounded-xl
                      text-gray-600
                      hover:bg-slate-200
                      transition
                    "
                  >
                    Usuarios
                  </Link>

                  <Link
                    href="/admin/audit"
                    className="
                      px-3
                      py-2
                      rounded-xl
                      text-gray-600
                      hover:bg-slate-200
                      transition
                    "
                  >
                    Auditoría
                  </Link>
                </>
              )}

              <Link
                href="/flows"
                className="
                  px-3
                  py-2
                  rounded-xl
                  text-gray-600
                  hover:bg-slate-200
                  transition
                "
              >
                Flows
              </Link>

              <Link
                href="/trash"
                className="
                  inline-flex
                  items-center
                  gap-2
                  px-3
                  py-2
                  rounded-xl
                  text-gray-600
                  hover:bg-slate-200
                  transition
                "
              >
                Papelera
              </Link>

              <button
                onClick={handleLogout}
                className="
                  px-3
                  py-2
                  rounded-xl
                  text-red-600
                  hover:bg-red-100
                  transition
                "
              >
                Cerrar sesión
              </button>

            </div>

          </div>
          {/* BUSCADOR */}
          <div className="md:hidden">
            <input
              type="text"
              placeholder="Buscar documento..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="
                w-full
                bg-slate-50
                border
                border-slate-300
                rounded-xl
                px-4
                py-2
                text-black
                focus:outline-none
                focus:ring-2
                focus:ring-blue-300
              "
            />

          </div>
          {/* MENÚ MÓVIL */}

          {menuOpen && (

            <div
              className="
                md:hidden
                flex
                flex-col
                gap-2
                p-3
                rounded-2xl
                bg-slate-50
                border
                border-slate-200
              "
            >

              <Link
                href="/upload"
                className="
                  px-4
                  py-2
                  rounded-xl
                  text-blue-500
                  font-medium
                  hover:bg-blue-100
                  transition
                  text-center
                "
              >
                Subir documento
              </Link>

              {session?.user?.role === 'ADMIN' && (
                <>
                  <Link
                    href="/admin/users"
                    className="
                      w-full
                      text-center
                      px-4
                      py-3
                      rounded-xl
                      text-slate-700
                      hover:bg-slate-200
                      transition
                    "
                  >
                    Usuarios
                  </Link>

                  <Link
                    href="/admin/audit"
                    onClick={() => setMenuOpen(false)}
                    className="
                      w-full
                      text-center
                      px-4
                      py-3
                      rounded-xl
                      text-slate-700
                      hover:bg-slate-200
                      transition
                    "
                  >
                    Auditoría
                  </Link>
                </>
              )}

              <Link
                href="/flows"
                className="
                  w-full
                  text-center
                  px-4
                  py-3
                  rounded-xl
                  text-slate-600
                  hover:bg-slate-200
                  transition
                  "
              >
                Flows
              </Link>

              <Link
                href="/trash"
                className="
                  w-full
                  flex
                  items-center
                  justify-center
                  gap-2
                  px-4
                  py-3
                  rounded-xl
                  text-slate-600
                  hover:bg-slate-200
                  transition
                "
              >
                Papelera
              </Link>

              <button
                onClick={handleLogout}
                className="
                  w-full
                  text-center
                  px-4
                  py-3
                  rounded-xl
                  text-red-600
                  hover:bg-red-100
                  transition
                  "
              >
                Cerrar sesión
              </button>
            </div>
          )}
          </div>  
        </div>
      </header>

      {/* ESTADÍSTICAS DOCUMENTALES */}
      {!loading && (
        <section className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 pt-6">

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch">

            {/* TOTAL DOCUMENTOS */}
            <div className="
              bg-white
              rounded-xl
              shadow
              p-3
              sm:p-5
              min-w-0
              h-44
              lg:h-72
              flex
              flex-col
            ">

              <div className="flex items-center gap-2 sm:gap-3">

                <div className="bg-blue-100 text-blue-600 p-2 sm:p-3 rounded-xl shrink-0">
                  <FileText size={22} />
                </div>

                <h2 className="text-xs sm:text-sm font-semibold text-gray-700">
                  Total de documentos
                </h2>

              </div>

              <div className="flex-1 flex items-center justify-center">

                <p className="text-4xl sm:text-5xl font-bold text-slate-800">
                  {stats.totalDocuments}
                </p>

              </div>

              <p className="text-xs text-gray-400 text-center">
                Documentos registrados
              </p>

            </div>

            {/* TOP 3 */}
            <div className="
              bg-white
              rounded-xl
              shadow
              p-3
              sm:p-5
              min-w-0
              h-44
              lg:h-72
              flex
              flex-col
            ">

              <div className="flex items-center gap-2 sm:gap-3 mb-4">

                <div className="bg-amber-100 text-amber-600 p-2 sm:p-3 rounded-xl shrink-0">
                  <Trophy size={22} />
                </div>

                <h2 className="text-xs sm:text-sm font-semibold text-gray-700">
                  Documentos más utilizados
                </h2>

              </div>

              {stats.topDocuments.length === 0 ? (

                <div className="flex-1 flex flex-col items-center justify-center text-center">

                  <FileText
                    size={28}
                    className="text-gray-300 mb-2"
                  />

                  <p className="text-xs sm:text-sm font-medium text-gray-600">
                    Sin documentos con actividad
                  </p>

                  <p className="text-xs text-gray-400 mt-1">
                    Crea salas para visualizar tu Top 3.
                  </p>

                </div>

              ) : (

                <div className="space-y-3 overflow-y-auto min-h-0">

                  {stats.topDocuments.map((doc, index) => (

                    <div
                      key={doc.id}
                      className="flex flex-col gap-1 border-b border-gray-100 pb-2 last:border-0"
                    >

                      <div className="flex items-center gap-2 min-w-0">

                        <span className="text-xs font-bold text-blue-600 shrink-0">
                          #{index + 1}
                        </span>

                        <span
                          className="text-xs sm:text-sm text-gray-700 truncate"
                          title={doc.name}
                        >
                          {doc.name}
                        </span>

                      </div>

                      <span className="text-xs text-gray-400 pl-5">
                        {doc.roomCount} {doc.roomCount === 1 ? 'sala' : 'salas'}
                      </span>

                    </div>

                  ))}

                </div>

              )}

            </div>

            {/* GRÁFICA */}
            <div className="
              col-span-2
              bg-white
              rounded-xl
              shadow
              p-3
              sm:p-5
              min-w-0
              h-[340px]
              lg:h-72
              flex
              flex-col
            ">

              <div className="flex items-center gap-3 mb-3 shrink-0">

                <div className="bg-purple-100 text-purple-600 p-2 sm:p-3 rounded-xl shrink-0">
                  <Activity size={22} />
                </div>

                <div className="min-w-0">

                  <h2 className="text-sm font-semibold text-gray-800">
                    Mi actividad
                  </h2>

                  <p className="text-xs text-gray-500 mt-1">
                    Actividad registrada durante el mes
                  </p>

                </div>

              </div>

              <div className="flex-1 min-h-0 text-gray-600 min-w-0">

                <DocumentActivityChart
                  data={stats.monthlyActivity}
                />

              </div>

            </div>

          </div>

        </section>
      )}

      {/* CONTENIDO */}
      <main className="w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 py-6">

        {/* LOADING */}
        {loading && (

          <>

            {/* STATS SKELETON */}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">

              {[1, 2, 3, 4].map((item) => (

                <div
                  key={item}
                  className="
                    bg-white
                    rounded-xl
                    shadow
                    p-5
                    animate-pulse
                  "
                >

                  <div className="h-4 bg-gray-200 rounded w-24 mb-3" />

                  <div className="h-8 bg-gray-200 rounded w-16" />

                </div>

              ))}

            </div>

            {/* DOCUMENTOS SKELETON */}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl-grid-cols-4 gap-4">

              {[1, 2, 3, 4, 5, 6, 7, 8].map((item) => (

                <div
                  key={item}
                  className="
                    bg-white
                    rounded-xl
                    shadow-md
                    p-5
                    animate-pulse
                  "
                >

                  <div className="h-5 bg-gray-200 rounded w-3/4 mb-4" />

                  <div className="h-40 bg-gray-200 rounded-lg mb-4" />

                  <div className="h-10 bg-gray-200 rounded mb-2" />

                  <div className="h-10 bg-gray-200 rounded mb-2" />

                  <div className="h-10 bg-gray-200 rounded" />

                </div>

              ))}

            </div>

          </>

        )}

        {/* ESTADO VACÍO */}
        {!loading && docs.length === 0 && (
          <div
            className="
              bg-white
              rounded-2xl
              shadow-sm
              border
              border-gray-200
              p-12
              text-center
              mb-6
            "
          >
            <div className="flex justify-center mb-4 text-gray-400">
              <FileText size={64} />
            </div>

            <h2 className="text-2xl font-bold text-gray-800 mb-3">
              ¡Bienvenido a Doc-Editor!
            </h2>

            <p className="text-gray-500 max-w-lg mx-auto">
              Todavía no tienes documentos registrados.
              Carga tu primer documento y comienza a crear
              salas de firma, gestionar procesos y hacer
              seguimiento a tus documentos.
            </p>
          </div>
        )}

        {!loading && docs.length > 0 && filteredDocs.length === 0 && (

          <div
            className="
              bg-white
              rounded-2xl
              shadow-sm
              border
              p-12
              text-center
            "
          >
            <div className="flex justify-center mb-4">
              <Search size={64} className="text-gray-400"/>
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">
              No encontramos documentos
            </h2>
            <p className="text-gray-500">
              Prueba con otro término de búsqueda.
            </p>
          </div>
        )}

        {!loading && filteredDocs.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">

            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="
                  bg-white
                  rounded-xl
                  shadow-md
                  p-5
                  hover:shadow-lg
                  transition
                  flex
                  flex-col
                  justify-between
                  min-w-0
                "
              >
                <div>
                  <div className="flex items-start gap-2 mb-3">
                    <FileText
                      size={20}
                      className="text-gray-500 mt-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold text-gray-800 truncate">
                        {doc.name}
                      </h2>
                      <p className="text-xs text-gray-500 mt-1">
                        Salas completadas:

                        <span className="font-semibold text-green-600 ml-1">
                          {doc.completedRooms ?? 0}/
                          {doc.totalRooms ?? 0}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="w-full h-40 border rounded-lg overflow-hidden bg-gray-50">
                    <div className="scale-[0.25] sm:scale-[0.30] lg:scale-[0.35] flex justify-center origin-top">
                      <MiniPDFViewer file={doc.fileUrl} preview/>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-2">

                  {/* EDITAR */}
                  <Link
                    href={`/editor/${doc.id}`}
                    className="flex items-center justify-center gap-2 bg-blue-100 hover:bg-blue-200 text-blue-600 py-2 rounded"
                  >
                    <Pencil size={16} />
                    Editar
                  </Link>

                  {/* VER SALAS */}
                  <button
                    onClick={() => loadRooms(doc.id)}
                    className="flex items-center justify-center gap-2 bg-purple-100 text-purple-600 py-2 rounded hover:bg-purple-200 transition"
                  >
                    Ver salas
                  </button>

                  {/* ESTADO */}
                  {roomsLoading[doc.id] && (
                    <p className="text-xs text-gray-400 text-center">
                      Cargando salas...
                    </p>
                  )}

                  {roomsError[doc.id] && (
                    <p className="text-xs text-red-500 text-center">
                      {roomsError[doc.id]}
                    </p>
                  )}

                  {/* LISTA DE SALAS */}
                  {rooms[doc.id] && rooms[doc.id].length === 0 && !roomsLoading[doc.id] && (
                    <p className="text-xs text-gray-400 text-center">
                      No hay salas creadas
                    </p>
                  )}

                  <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                    {rooms[doc.id]?.map((room) => (
                    <div
                      key={room.id}
                      className="bg-gray-50 border rounded-lg p-3 flex flex-col gap-2"
                    >
                      {/* LINK */}
                      <p className="text-xs text-gray-500 break-all">
                        {`${window.location.origin}/room/${room.link}`}
                      </p>
                      <div className="flex justify-between items-center text-xs">

                      {room.status === 'certified' && (
                        <span
                          className="
                            px-2
                            py-1
                            rounded-full
                            text-xs
                            font-semibold
                            bg-blue-100
                            text-blue-700
                          "
                        >
                        Certificada
                        </span>
                      )}

                      {room.status === 'completed' && (
                        <span className="px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                          Completada
                        </span>
                      )}

                      {room.status === 'pending' && (
                        <span className="px-2 py-1 rounded-full text-xs font-semibold bg-amber-100 text-yellow-600">
                          Pendiente
                        </span>
                      )}

                      {room.status === 'not_started' && (
                        <span className="px-2 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-600">
                          Sin iniciar
                        </span>
                      )}

                      <span className="text-gray-400">
                        {room.answeredFields}/
                        {room.totalFields}
                      </span>

                    </div>

                      {/* BOTONES */}
                      <div className="grid grid-cols-4 gap-2">

                        {/* ABRIR */}
                        <Link
                          href={`/room/${room.link}`}
                          className="flex items-center justify-center h-10 rounded bg-purple-100 text-purple-600 hover:bg-purple-200 transition"
                          title="Abrir sala"
                        >
                          <ExternalLink size={16} />
                        </Link>

                        {/* COPIAR */}
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(
                              `${window.location.origin}/room/${room.link}`
                            )

                            Swal.fire({
                              toast: true,
                              position: 'top-end',
                              icon: 'success',
                              title: 'Link copiado',
                              showConfirmButton: false,
                              timer: 1500,
                            })
                          }}
                          className="flex items-center justify-center h-10 rounded bg-blue-100 text-blue-600 hover:bg-blue-200 transition"
                          title="Copiar link"
                        >
                          <Copy size={16} />
                        </button>

                        {/* DESCARGAR */}
                        <button
                          onClick={async () => {
                            try {
                              const res = await fetch(
                                `/api/export-room/${room.id}`
                              )

                              if (!res.ok) {
                                const error = await res.text()
                                console.error(error)
                                return
                              }

                              const blob = await res.blob()

                              const url = URL.createObjectURL(blob)

                              const a = document.createElement('a')

                              a.href = url
                              a.download = `${doc.name}-firmado.pdf`

                              a.click()
                              Swal.fire({
                                toast: true,
                                position: 'top-end',
                                icon: 'success',
                                title: 'PDF descargado',
                                timer: 1500,
                                showConfirmButton: false,
                              })
                              URL.revokeObjectURL(url)
                            } catch (error) {
                              console.error(error)

                              Swal.fire({
                                toast: true,
                                position: 'top-end',
                                icon: 'error',
                                title: 'Error descargando PDF',
                                timer: 2500,
                                showConfirmButton: false,
                              })
                            }
                          }}
                          className="flex items-center justify-center h-10 rounded bg-green-100 text-green-600 hover:bg-green-200 transition"
                          title="Descargar PDF"
                        >
                          <Download size={16} />
                        </button>

                        {/* ELIMINAR */}
                        <button
                          onClick={() => handleDeleteRoom(doc.id, room)}
                          className="flex items-center justify-center h-10 rounded bg-red-100 text-red-600 hover:bg-red-200 transition"
                          title="Eliminar sala"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                  {/* ELIMINAR */}
                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="flex items-center justify-center gap-2 bg-red-100 text-red-600 py-2 rounded hover:bg-red-200"
                  >
                    <Trash2 size={16} />
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {tutorialOpen &&
        session?.user?.id &&
        session?.user?.role && (
          <RoleTutorial
            role={
              session.user.role as
                | 'ADMIN'
                | 'MANAGER'
                | 'USER'
            }
            onClose={() => {
              const storageKey = `doc-editor-tutorial-v1-${session.user.id}`

              localStorage.setItem(
                storageKey,
                'completed'
              )
              setTutorialOpen(false)
            }}
          />
        )}
    </div>
  )
}