'use client'

import Swal from 'sweetalert2'
import dynamic from 'next/dynamic'
import { ArrowLeft, LogOut, Menu, X, FileCheck2, Award } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { socket } from '@/lib/socket-client'
import { useSession, signOut, } from 'next-auth/react'
import { useEffect, useState, useRef } from 'react'
import SignatureModal from '@/components/SignatureModal'

const PDFViewer = dynamic(() => import('@/components/PDFViewer'), {
  ssr: false,
})

type Field = {
  id: string
  x: number
  y: number
  width: number
  height: number
  xRatio?: number
  yRatio?: number
  widthRatio?: number
  heightRatio?: number
  page?: number
  pageWidth?: number
  pageHeight?: number
  type?: 'text' | 'signature' | 'number'
}

type RoomData = {
  id: string
  isCompleted: boolean
  responses: {
    fieldId: string
    value: string
  }[]

  document: {
    fileUrl: string
    fields: Field[]
    name?: string
  }
}

export default function RoomPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [data, setData] = useState<RoomData | null>(null)
  const [roomLink, setRoomLink] = useState('')
  const [values, setValues] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [activeField, setActiveField] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const {data: session, status,} = useSession()
  const [saving, setSaving] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  
  // CONTROL DE AUTOGUARDADO

  const lastSavedValuesRef = useRef('')

  const valuesRef =
    useRef<Record<string, string>>({})

  const savePromiseRef =
    useRef<Promise<void> | null>(null)

  const autoSaveTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null)

  const autoSaveStatusTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null)

  const finishingRef = useRef(false)  

  const [autoSaveStatus, setAutoSaveStatus] =
  useState<
    'idle' |
    'saving' |
    'saved'
  >('idle')

  const router = useRouter()

  async function handleLogout() {
    const result = await Swal.fire({
      icon: 'question',
      iconColor: '#3b82f6',

      title: '¿Cerrar sesión?',
      text: 'Tu sesión actual finalizará.',

      showCancelButton: true,

      confirmButtonText: 'Cerrar sesión',
      cancelButtonText: 'Cancelar',

      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#98a0b1',
    })

    if (!result.isConfirmed) return

    await signOut({
      callbackUrl: '/login',
    })
  }

  const [containerSize, setContainerSize] = useState({
    width: 1,
    height: 1,
  })
  const [pagesInfo, setPagesInfo] = useState<
    {
      pageNumber: number
      pdfWidth: number
      pdfHeight: number
      renderWidth: number
      renderHeight: number
    }[]
  >([])

  async function loadRoom() {
    try {
      const { id } = await params

      setRoomLink(id)

      const res = await fetch(
        `/api/room/${encodeURIComponent(id)}`,
        {
          cache: 'no-store',
        }
      )

      if (!res.ok) {
        let serverMessage = ''

        try {
          const result = await res.json()

          serverMessage =
            typeof result.error === 'string'
              ? result.error
              : ''
        } catch {
          // La API no devolvió JSON.
        }

        let title = 'No fue posible abrir el documento'

        let message =
          'Ocurrió un problema al cargar la sala. Inténtalo nuevamente.'

        switch (res.status) {
          case 401:
            title = 'Sesión no autorizada'
            message =
              'Debes iniciar sesión para acceder al documento.'
            break

          case 403:
            title = 'Acceso denegado'
            message =
              'No tienes permisos para acceder a esta sala.'
            break

          case 404:
            title = 'Documento no encontrado'
            message =
              'La sala solicitada no existe o ya no está disponible.'
            break

          case 500:
            title = 'Error del servidor'
            message =
              'No fue posible consultar el documento. Inténtalo nuevamente.'
            break
        }

        console.error('ERROR CARGANDO SALA:', {
          status: res.status,
          roomLink: id,
          serverMessage,
        })

        await Swal.fire({
          icon: 'error',
          title,
          text: message,
          confirmButtonText: 'Regresar',
          confirmButtonColor: '#3b82f6',
          allowOutsideClick: false,
          allowEscapeKey: false,
        })

        router.back()

        return null
      }

      const json: RoomData = await res.json()

      const initialValues: Record<string, string> = {}

      json.responses.forEach(response => {
        initialValues[response.fieldId] =
          response.value
      })

      valuesRef.current = initialValues

      lastSavedValuesRef.current =
        JSON.stringify(initialValues)

      setValues(initialValues)
      setData(json)
      setAutoSaveStatus('idle')

      return json

    } catch (error) {
      console.error(
        'ERROR INESPERADO CARGANDO SALA:',
        error
      )

      await Swal.fire({
        icon: 'error',
        title: 'Error de conexión',
        text:
          'No fue posible comunicarse con el servidor. Comprueba tu conexión e inténtalo nuevamente.',
        confirmButtonText: 'Entendido',
        confirmButtonColor: '#3b82f6',
      })

      return null
    }
  }


  useEffect(() => {

    if (status === 'loading') {
      return
    }

    if (!session) {

      router.push(
        `/login?redirect=${encodeURIComponent(
          window.location.pathname
        )}`
      )

      return

    }

  }, [
    session,
    status,
    router,
  ])

  useEffect(() => {

    if (
      status !== 'authenticated'
    ) {
      return
    }

    async function initializeRoom() {

      const room = await loadRoom()

      if (!room) return

      setLoading(false)

    }

    initializeRoom()

  }, [params, status])

  useEffect(() => {

  if (!data?.id) return

  const currentRoomId = data.id

  function joinRoom() {

    socket.emit(
      'join-room',
      currentRoomId
    )

  }

  // Cuando Socket.IO se conecte o reconecte
  socket.on('connect', joinRoom)

  // Si ya está conectado, unirse inmediatamente
  if (socket.connected) {

    joinRoom()

  } else {

    socket.connect()

  }

  return () => {

    socket.off('connect', joinRoom)

  }

}, [data?.id])

  useEffect(() => { if (!containerRef.current) return

    const updateSize = () => {
      setContainerSize({
        width: containerRef.current?.clientWidth || 1,
        height: containerRef.current?.clientHeight || 1,
      })
    }

    updateSize()

    const observer = new ResizeObserver(updateSize)

    observer.observe(containerRef.current)
    setTimeout(() => {
      document.querySelector('.react-pdf__Page')

    }, 1000)
    return () => observer.disconnect()
  }, [data])
  useEffect(() => {

    function handleFieldUpdated(
      payload: {
        fieldId: string
        value: string
      }
    ) {

      const updatedValues = {
        ...valuesRef.current,
        [payload.fieldId]: payload.value,
      }

      valuesRef.current = updatedValues

      setValues(updatedValues)
    }

    socket.on('field-updated', handleFieldUpdated)

    return () => {

      socket.off(
        'field-updated',
        handleFieldUpdated
      )

    }

  }, [])
  useEffect(() => {

  if (!data?.id) return

  const currentRoomId = data.id

  async function handleRoomUpdated(
    payload: { roomId: string }
  ) {

    if (
      payload.roomId !== currentRoomId
    ) {
      return
    }

    const { id: roomLink } = await params

    try {

      const res = await fetch(
        `/api/room/${roomLink}`,
        {
          cache: 'no-store',
        }
      )

      if (!res.ok) return

      const updatedRoom: RoomData =
        await res.json()

      setData(updatedRoom)

      if (updatedRoom.isCompleted) {

        const updatedValues:
          Record<string, string> = {}

        updatedRoom.responses.forEach(
          response => {

            updatedValues[response.fieldId] =
              response.value

          }
        )

        valuesRef.current = updatedValues

        setValues(updatedValues)

        lastSavedValuesRef.current =
          JSON.stringify(updatedValues)

        setAutoSaveStatus('idle')

      }

    } catch (error) {

      console.error(
        'Error actualizando sala:',
        error
      )

    }

  }

  socket.on(
    'room-updated',
    handleRoomUpdated
  )

  return () => {

    socket.off(
      'room-updated',
      handleRoomUpdated
    )

  }

}, [data?.id, params])

  
  function handleChange(fieldId: string, value: string) {
    const updatedValues = {
      ...valuesRef.current,
      [fieldId]: value,
    }

    valuesRef.current = updatedValues

    setValues(updatedValues)
    if (data) {

      socket.emit(
        'field-updated',
        {
          roomId: data.id,
          fieldId,
          value,
        }
      )

    }

  }

  function openSignature(fieldId: string) {
    setActiveField(fieldId)
    setShowModal(true)
  }

  function handleSaveSignature(base64: string) {

    if (!activeField) return

    const updatedValues = {
      ...valuesRef.current,
      [activeField]: base64,
    }

    valuesRef.current = updatedValues

    setValues(updatedValues)

    if (data) {
      socket.emit(
        'field-updated',
        {
          roomId: data.id,
          fieldId: activeField,
          value: base64,
        }
      )
    }

    setShowModal(false)
  }

  async function handleSubmit() {
    if (!data) return
    if (saving) return

    setSaving(true)

    const missingFields = data.document.fields.filter(field =>!values[field.id])
  
    if (missingFields.length > 0) {

      await Swal.fire({
        icon: 'warning',
        title: 'Campos pendientes',
        text:
          'Debes completar todos los campos.',
        confirmButtonColor: '#3b82f6',
      })
      
      setSaving(false)

      return

    }

    const confirmation =
      await Swal.fire({
        icon: 'warning',
        title:'Finalizar documento',
        text:'Una vez guardado ya no podrá ser editado.',
        showCancelButton: true,
        confirmButtonText:'Finalizar',
        cancelButtonText:'Cancelar',
        confirmButtonColor:'#3b82f6',
      })

    if (
      !confirmation.isConfirmed
    ) {
      setSaving(false)
      return
    }
    // =====================================
    // BLOQUEAR NUEVOS AUTOGUARDADOS
    // =====================================

    finishingRef.current = true

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current)
    }

    if (autoSaveStatusTimerRef.current) {
      clearTimeout(autoSaveStatusTimerRef.current)
    }

    try {

      // =====================================
      // 1. ESPERAR AUTOGUARDADO ANTERIOR
      // =====================================

      if (savePromiseRef.current) {
        await savePromiseRef.current
      }

      // =====================================
      // 2. PREPARAR RESPUESTAS DEFINITIVAS
      // =====================================

      const finalResponses =
        Object.entries(valuesRef.current).map(
          ([fieldId, value]) => ({
            fieldId,
            value,
            roomId: data.id,
          })
        )

      // =====================================
      // 3. GUARDAR RESPUESTAS DEFINITIVAS
      // =====================================

      const res = await fetch('/api/responses', {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          responses: finalResponses,
        }),
      })

      if (!res.ok) {
        throw new Error(
          'No fue posible guardar las respuestas finales.'
        )
      }

      // =====================================
      // 4. FINALIZAR SALA
      // =====================================

      const completeRes = await fetch(
        `/api/room/${data.id}/complete`,
        {
          method: 'POST',
        }
      )

      if (!completeRes.ok) {
        throw new Error(
          'No fue posible finalizar el documento.'
        )
      }
        
    await loadRoom()
    // Cancelar autoguardado pendiente
    if (autoSaveTimerRef.current) {
      clearTimeout(
        autoSaveTimerRef.current
      )
    }

    setAutoSaveStatus('idle')

    localStorage.removeItem(`room-${data.id}`)
    
    await Swal.fire({
      icon: 'success',
      iconColor: '#22c55e',
      title: 'Documento finalizado',
      text: 'La información se guardó correctamente.',
      confirmButtonColor: '#3b82f6',
    })
  } catch {
    await Swal.fire({
      icon: 'error',
      iconColor: '#ef4444',
      title: 'Error',
      text: 'No fue posible guardar la información.',
      confirmButtonColor: '#3b82f6',
    })
  } finally {
    finishingRef.current = false
    setSaving(false)
  }
}

// =====================================
// GUARDADO CENTRALIZADO DEFINITIVO
// =====================================

async function saveResponses(
  roomId: string
): Promise<void> {

  while (true) {

    // Esperar cualquier guardado anterior.
    if (savePromiseRef.current) {
      await savePromiseRef.current
      continue
    }

    const snapshot =
      JSON.stringify(valuesRef.current)

    if (
      snapshot === lastSavedValuesRef.current
    ) {
      return
    }

    const snapshotValues =
      JSON.parse(snapshot) as Record<string, string>

    const responses =
      Object.entries(snapshotValues).map(
        ([fieldId, value]) => ({
          fieldId,
          value,
          roomId,
        })
      )

    setAutoSaveStatus('saving')

    const task = (async () => {

      const response = await fetch(
        '/api/responses',
        {
          method: 'POST',

          headers: {
            'Content-Type':
              'application/json',
          },

          body: JSON.stringify({
            responses,
          }),
        }
      )

      if (!response.ok) {
        throw new Error(
          'No fue posible guardar las respuestas.'
        )
      }

      lastSavedValuesRef.current = snapshot

    })()

    savePromiseRef.current = task

    try {
      await task
    } finally {
      if (savePromiseRef.current === task) {
        savePromiseRef.current = null
      }
    }

    // Si cambiaron los valores durante la solicitud,
    // el bucle enviará una nueva versión.
  }
}

// =====================================
// AUTOGUARDADO CON DEBOUNCE
// =====================================

useEffect(() => {

  if (!data?.id) return
  if (data.isCompleted) return
  if (saving) return
  if (finishingRef.current) return

  const snapshot =
    JSON.stringify(values)

  if (
    snapshot === lastSavedValuesRef.current
  ) {
    return
  }

  const timeout = setTimeout(async () => {

    try {

      await saveResponses(data.id)

      if (!finishingRef.current) {

        setAutoSaveStatus('saved')

        if (autoSaveStatusTimerRef.current) {
          clearTimeout(
            autoSaveStatusTimerRef.current
          )
        }

        autoSaveStatusTimerRef.current =
          setTimeout(() => {
            setAutoSaveStatus('idle')
          }, 5000)
      }

    } catch (error) {

      console.error(
        'ERROR EN AUTOGUARDADO:',
        error
      )

      setAutoSaveStatus('idle')

      Swal.fire({
        toast: true,
        position: 'bottom-end',
        icon: 'error',
        title:
          'No fue posible guardar automáticamente',
        showConfirmButton: false,
        timer: 4000,
      })
    }

  }, 3000)

  return () => clearTimeout(timeout)

}, [
  values,
  data?.id,
  data?.isCompleted,
  saving,
])

// =====================================
// LIMPIEZA DE TEMPORIZADORES
// =====================================

useEffect(() => {

  return () => {

    if (autoSaveTimerRef.current) {
      clearTimeout(
        autoSaveTimerRef.current
      )
    }

    if (autoSaveStatusTimerRef.current) {
      clearTimeout(
        autoSaveStatusTimerRef.current
      )
    }

  }

}, [])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 flex-col">
        <p className="text-gray-600 mb-3 font-medium">
          Cargando documento
        </p>

        <div className="flex gap-2">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="w-3 h-3 bg-blue-500 rounded-full"
              style={{
                animation: 'loadingDots 1.2s infinite',
                animationDelay: `${i * 0.2}s`,
              }}
            />
          ))}
        </div>

        <style jsx>{`
          @keyframes loadingDots {
            0%,
            80%,
            100% {
              transform: scale(0.6);
              opacity: 0.4;
            }

            40% {
              transform: scale(1.2);
              opacity: 1;
            }
          }
        `}</style>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-8 rounded-xl shadow text-center">

          <div className="text-5xl mb-4">
            ⚠️
          </div>

          <h2 className="text-xl font-bold text-gray-800 mb-2">
            Documento no disponible
          </h2>

          <p className="text-gray-500">
            No fue posible cargar el documento solicitado.
          </p>

        </div>
      </div>
    )
  }
  
  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">

      {/* HEADER */}
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200 shadow-sm">

        <div className="max-w-[1600px] mx-auto-px-3 sm:px-6 py-3">

          {/* FILA PRINCIPAL */}
          <div className="flex items-center justify-between gap-3">

            {/* IZQUIERDA: TÍTULO * GUARDADO */}
            <div className="flex items-center gap-3 min-w-0 flex-1">

              <button
                type="button"
                onClick={() => router.back()}
                aria-label="Volver"
                className="text-slate-600 hover:text-slate-900*shrink-0"
              >
                <ArrowLeft size={27} />
              </button>

              <div className="min-w-0*flex-1">

                <h1
                className="font-semibold text-slate-800 truncate text-sm sm:text-bas*"
                  title={data.document.name || 'Documento'}
                >
                {data.document.name || 'documento'}
                </h1>

              {/* INDICADOR DE AUTOGUARDADO */}
                <div className="mt-1 m*n-h-4 text-xs">

                  {autoSaveStatus === 'saving' && (
                  <span className="inline-flex items-center gap-1.5 text-amber-600 font-medium">
                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                      Guardando cambios...
                    </span>
                  )}

                  {autoSaveStatus === 'saved' && (
                    <span className="inline-flex items-center gap-1.5 text-green-600 font-medium">
                      <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />
                      Guardado automáticamente
                    </span>
                  )}

                </div>

              </div>
            </div>

            {/* DERECHA: BOTONES ESCRITORIO */}
            <div className="hidden md:flex items-center gap-2 shrink-0">

              {data.isCompleted ? (
                <button
                  type="button"
                  onClick={() => router.push(`/certificate/${data.id}`)}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-700 px-4 py-2 text-sm font-semibold transition"
                >
                  <Award size={17} />
                  Ver certificado
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading || saving}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-2 rounded-lg bg-green-100 hover:bg-green-200 text-green-700 px-4 py-2 text-sm font-semibold transition disabled:opacity-50"
                >
                  <FileCheck2 size={17} />
                  {saving ? 'Finalizando...' : 'Finalizar documento'}
                </button>
              )}

              {session?.user?.role === 'USER' && (
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-100 hover:bg-red-200 text-red-600 px-4 py-2 text-sm font-semibold transition"
                >
                  <LogOut size={17} />
                  Cerrar sesión
                </button>
              )}

            </div>

            {/* DERECHA: MENÚ MÓVIL */}
            <div className="relative md:hidden shrink-0">

              <button
                type="button"
                onClick={() => setMenuOpen(prev => !prev)}
                aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={menuOpen}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 transition"
              >
                {menuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-xl p-2 z-[70]">

                  {data.isCompleted ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false)
                        router.push(`/certificate/${data.id}`)
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      <Award size={18} />
                      Ver certificado
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={loading || saving}
                      onClick={() => {
                        setMenuOpen(false)
                        void handleSubmit()
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-semibold text-green-700 hover:bg-green-50 disabled:opacity-50"
                    >
                      <FileCheck2 size={18} />
                      {saving ? 'Finalizando...' : 'Finalizar documento'}
                    </button>
                  )}

                  {session?.user?.role === 'USER' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false)
                        void handleLogout()
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-semibold text-red-600 hover:bg-red-50"
                    >
                      <LogOut size={18} />
                      Cerrar sesión
                    </button>
                  )}

                </div>
              )}

            </div>

          </div>

        </div>

      </header>

      {/* CONTENIDO */}
      <div className="flex flex-1 justify-center p-2 sm:p-6 overflow-x-auto overflow-y-auto">
        <div ref={containerRef} className="relative bg-white shadow-lg rounded-lg w-fit">

          <PDFViewer
            file={data.document.fileUrl}
            onPagesRendered={setPagesInfo}
          />

          {data.document.fields.map((f) => {
            const isSignature = f.type === 'signature'
            const isNumber = f.type === 'number'
            const pageInfo =
            pagesInfo.find(
              p =>
                p.pageNumber ===
                (f.page ?? 1)
            )
            if (!pageInfo) {
              return null
            }

            const renderWidth =
            pageInfo.renderWidth

            const renderHeight =
            pageInfo.renderHeight
            const pageOffsetTop =
            pagesInfo.filter(
              p =>
                p.pageNumber <
                (f.page ?? 1)
            )
            .reduce(
              (total, p) =>
                total + p.renderHeight,
              0
            )
          return (
              <div
                key={f.id}
                style={{
                  position: 'absolute',

                  top:
                  pageOffsetTop +
                  (
                    (f.yRatio ?? 0) *
                    renderHeight
                  ),

                  left:
                  (f.xRatio ?? 0) *
                  renderWidth,

                  width:
                  (f.widthRatio ?? 0) *
                  renderWidth,

                  height:
                  (f.heightRatio ?? 0) *
                  renderHeight,

                  zIndex: 10,
                }}
              >
                {isSignature ? (
                  values[f.id] ? (
                    <img
                      src={values[f.id]}
                      className={`
                        w-full
                        h-full
                        object-contain
                        ${
                          data.isCompleted
                            ? ''
                            : 'border border-red-400'
                        }
                      `}
                    />
                  ) : (
                    <button disabled={data.isCompleted}
                      onClick={() => openSignature(f.id)}
                      className="w-full h-full border-2 border-red-400 bg-gray-50 text-xs text-gray-500 rounded"
                    >
                      Firma aquí
                    </button>
                  )
                ) : (
                  <input disabled={data.isCompleted}
                    type={isNumber ? 'number' : 'text'}
                    placeholder={
                      isNumber
                        ? 'Ingrese número'
                        : 'Escribe aquí'
                    }
                    value={values[f.id] || ''}
                    onChange={(e) => {
                      if (isNumber) {
                        handleChange(
                          f.id,
                          e.target.value.replace(/[^\d]/g, '')
                        )
                      } else {
                        handleChange(
                          f.id,
                          e.target.value
                        )
                      }
                    }}
                    className={`
                      w-full h-full
                      border-2
                      bg-white
                      text-black
                      rounded
                      px-1
                      text-sm
                      ${
                        data.isCompleted
                        ? 'border-0 outline-none border-white'
                        : isNumber
                          ? 'border-amber-500'
                          : 'border-blue-500'
                      }
                    `}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* MODAL */}
      {showModal && (
        <SignatureModal
          onSave={handleSaveSignature}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  )
}