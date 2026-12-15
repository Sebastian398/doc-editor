'use client'

import Swal from 'sweetalert2'
import dynamic from 'next/dynamic'
import { ArrowLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { socket } from '@/lib/socket-client'
import { useSession } from 'next-auth/react'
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
  const [values, setValues] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [activeField, setActiveField] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const {data: session, status,} = useSession()
  const [saving, setSaving] = useState(false)
  const [autoSaveStatus, setAutoSaveStatus] =
  useState<
    'idle' |
    'saving' |
    'saved'
  >('idle')

  const router = useRouter()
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

      const res = await fetch(`/api/room/${id}`)
      if (!res.ok) {
        throw new Error(
          'Error cargando room'
        )
      }

      const json = await res.json()

      setData(json)

      const initialValues: Record<string, string> = {}

      json.responses.forEach(
        (r: {
          fieldId: string
          value: string
        }) => {

          initialValues[r.fieldId] =
            r.value

        }
      )

      setValues(initialValues)

      return json

    } catch (err) {

      console.error(err)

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

      if (!room) {
        return
      }

      setLoading(false)
      
      socket.emit(
        'join-room',
        room.id
      )

      setLoading(false)

    }

    initializeRoom()

  }, [params, status])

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

      setValues((prev) => ({
        ...prev,
        [payload.fieldId]:
          payload.value,
      }))

    }

    socket.on(
      'field-updated',
      handleFieldUpdated
    )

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

  let active = true

  // =====================================
  // CONSULTAR ESTADO ACTUAL DE LA SALA
  // =====================================

  async function refreshRoom() {

    try {

      const res = await fetch(
        `/api/room/${currentRoomId}`,
        {
          cache: 'no-store',
        }
      )

      if (!res.ok) {
        throw new Error(
          'No fue posible actualizar la sala'
        )
      }

      const updatedRoom: RoomData =
        await res.json()

      if (!active) return

      setData(updatedRoom)

      // Si la sala ya fue finalizada,
      // sincronizar respuestas definitivas.

      if (updatedRoom.isCompleted) {

        const updatedValues:
          Record<string, string> = {}

        updatedRoom.responses.forEach(
          (response) => {

            updatedValues[response.fieldId] =
              response.value

          }
        )

        setValues(updatedValues)

        setAutoSaveStatus('idle')

      }

    } catch (error) {

      console.error(
        'Error actualizando estado de sala:',
        error
      )

    }

  }

  // =====================================
  // UNIRSE A LA SALA
  // =====================================

  function joinRoom() {

    socket.emit(
      'join-room',
      currentRoomId
    )

  }

  // =====================================
  // CUANDO SOCKET.IO SE CONECTA
  // O RECONECTA
  // =====================================

  function handleConnect() {

    console.log(
      'Socket conectado. Sincronizando sala:',
      currentRoomId
    )

    joinRoom()

    void refreshRoom()

  }

  // =====================================
  // CUANDO OTRO DISPOSITIVO ACTUALIZA
  // LA SALA
  // =====================================

  function handleRoomUpdated(
    payload?: { roomId?: string }
  ) {

    if (
      payload?.roomId !== currentRoomId
    ) {
      return
    }

    void refreshRoom()

  }

  // =====================================
  // REGISTRAR EVENTOS
  // =====================================

  socket.on(
    'connect',
    handleConnect
  )

  socket.on(
    'room-updated',
    handleRoomUpdated
  )

  // Si ya está conectado,
  // unirse inmediatamente.

  if (socket.connected) {

    joinRoom()

    void refreshRoom()

  }

  // =====================================
  // LIMPIEZA
  // =====================================

  return () => {

    active = false

    socket.off(
      'connect',
      handleConnect
    )

    socket.off(
      'room-updated',
      handleRoomUpdated
    )

  }

}, [data?.id])

  function handleChange(fieldId: string, value: string) {
    setValues((prev) => ({
      ...prev,
      [fieldId]: value,
    }))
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

    setValues((prev) => ({
      ...prev,
      [activeField]: base64,
    }))
    if (data && activeField) {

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
    const responses = Object.entries(values).map(
      ([fieldId, value]) => ({
        fieldId,
        value,
        roomId: data.id,
      })
    )

    try {
    const res = await fetch('/api/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ responses }),
    })

    if (!res.ok) {
      throw new Error()
    }
    
    const completeRes =
      await fetch(
        `/api/room/${data.id}/complete`,
        {
          method: 'POST',
        }
      )

    if (!completeRes.ok) {
      throw new Error()
    }
    
    await loadRoom()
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

    setSaving(false)
  }
}

async function autoSave() {

  if (!data) return

  if (data.isCompleted) return

  if (saving) return

  setAutoSaveStatus('saving')

  const responses =
    Object.entries(values).map(
      ([fieldId, value]) => ({
        fieldId,
        value,
        roomId: data.id,
      })
    )

  try {

    await fetch(
      '/api/responses',
      {
        method: 'POST',
        headers: {
          'Content-Type':
            'application/json'
        },
        body: JSON.stringify({
          responses
        })
      }
    )
    setAutoSaveStatus('saved')
    setTimeout(() => {

      setAutoSaveStatus('idle')

    }, 5000)

  } catch (err) {

    console.error(err)

    Swal.fire({
      toast: true,
      position: 'bottom-end',
      icon: 'error',
      title: 'No fue posible guardar automáticamente',
      showConfirmButton: false,
      timer: 4000,
      timerProgressBar: true,
    })

  }

}

useEffect(() => {

  if (!data) return

  localStorage.setItem(
    `room-${data.id}`,
    JSON.stringify(values)
  )

}, [values, data])

useEffect(() => {

  if (!data) return

  if (data.isCompleted) return

  if (saving) return

  const timeout = setTimeout(() => {

    autoSave()

  }, 3000)

  return () => clearTimeout(timeout)

}, [
  values,
  data?.id,
  data?.isCompleted,
  saving,
])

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
      <div className="sticky top-0 z-50 bg-white shadow-sm border-b px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            onClick={() =>
              router.back()
            }
            className="
              text-gray-600
              hover:text-black
            "
          >
            <ArrowLeft size={32} />
          </button>

          <h1 className="font-semibold text-gray-800">
            {data.document.name || 'Documento'}
          </h1>
          <div className="text-sm">

          {autoSaveStatus === 'saving' && (
            <span className="text-amber-600">
              ● Guardando...
            </span>
          )}
          {autoSaveStatus === 'saved' && (
            <span className="text-green-600">
              ✓ Guardado automáticamente
            </span>
          )}

        </div>
        </div>

        {data.isCompleted ? (

          <span
            className="
              inline-flex
              items-center
              justify-center
              bg-green-100
              text-green-700
              px-3
              py-2
              rounded-lg
              text-sm
              font-semibold
            "
          >
            ✓ Documento finalizado
          </span>
        ) : (
          <button
            type="button"
            disabled={loading || saving}
            onClick={handleSubmit}
            className="
              flex
              items-center
              justify-center
              bg-green-500
              text-white
              px-3
              sm:px-4
              py-2
              rounded-lg
              hover:bg-green-600
              transition
              disabled:opacity-50
            "
          >
            {saving
              ? 'Finalizando...'
              : 'Guardar documento'}
          </button>
        )}
      </div>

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