'use client'

import { useEffect, useState } from 'react'
import CanvasEditor from '@/components/canvaseditor'
import dynamic from 'next/dynamic'
import { Plus, ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import Toolbar from '@/components/toolbar'
import Swal from 'sweetalert2'

const PDFViewer = dynamic(() => import('@/components/PDFViewer'), {
  ssr: false,
})

type DocumentType = {
  id: string
  name: string
  fileUrl: string
}

export default function EditorPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [doc, setDoc] = useState<DocumentType | null>(null)

  // estados correctos
  const [tool, setTool] = useState<'text' | 'number' | 'signature'>('text')
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [saveFn, setSaveFn] = useState<() => void>(() => () => {})
  const [error, setError] = useState('')
  const [creatingRoom, setCreatingRoom] = useState(false)
  const [pagesInfo, setPagesInfo] = useState<
    {
      pageNumber: number
      pdfWidth: number
      pdfHeight: number
      renderWidth: number
      renderHeight: number
    }[]
  >([])
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    async function loadDoc() {
      const { id } = await params

      const res = await fetch(`/api/documents/${id}`)
      if (!res.ok) {

        setError('No fue posible cargar el documento.')

        return
      }

      const data = await res.json()
      setDoc(data)
    }

    loadDoc()
  }, [params])

  useEffect(() => {

 const checkMobile = () => {
  setIsMobile(
   window.innerWidth < 768
  )
 }

 checkMobile()

 window.addEventListener(
  'resize',
  checkMobile
 )

 return () =>
  window.removeEventListener(
   'resize',
   checkMobile
  )

}, [])

  async function createRoom(docId: string) {

    try {

      setCreatingRoom(true)
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: {'Content-Type': 'application/json',},
        body: JSON.stringify({documentId: docId,}),
      })

      if (!res.ok) {
        throw new Error()
      }

      const data = await res.json()

      navigator.clipboard.writeText(
        `${window.location.origin}/room/${data.link}`
      )

      await Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        iconColor: '#22c55e',
        title: 'Sala creada y enlace copiado',
        timer: 2000,
        showConfirmButton: false,
      })

    } catch {

      await Swal.fire({
        icon: 'error',
        iconColor: '#ef4444',
        title: 'Error',
        text: 'No fue posible crear la sala.',
        confirmButtonColor: '#3b82f6',
      })

    }finally {

      setCreatingRoom(false)

    }

  }

  if (error) {

    return (

      <div className="min-h-screen flex items-center justify-center bg-gray-100">

        <div className="bg-white p-8 rounded-xl shadow text-center">

          <h2 className="text-xl font-bold text-gray-800 mb-2">
            Error
          </h2>

          <p className="text-gray-500">
            {error}
          </p>

        </div>

      </div>

    )

  }

  if (!doc) {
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

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">

      {/* HEADER */}
      <div className="sticky top-0 z-50 bg-white shadow-sm border-b px-4 py-3 flex gap-3 items-center sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" className="text-gray-600 hover:text-black">
            <ArrowLeft size={35} />
          </Link>

          <h1 className="font-semibold text-gray-800">
            {doc.name}
          </h1>
        </div>

        <button onClick={() => createRoom(doc.id)} disabled={creatingRoom}
          className="sm:w-auto flex items-center gap-2 bg-purple-300 text-purple-500 px-4 py-2 rounded-lg hover:bg-purple-400 transition shadow"
        >
          
          {
            creatingRoom
            ? 'Creando...'
            : 'Crear sala'
          }
        </button>
      </div>
      {isMobile && (
        <div
          className="
          mx-4
          mt-3
          p-3
          rounded-lg
          border
          border-amber-300
          bg-amber-50
          text-amber-800
          text-sm
          "
        >
          Puedes visualizar documentos desde el teléfono, sin embargo, la creación y modificación de campos se recomienda realizarse desde un computador para evitar desajustes en el diseño.

        </div>

      )}
      {/* CONTENIDO */}
      <div className="flex-1 p-2 sm:p-4 md:p-6 overflow-auto">
        <div className="flex justify-center">
          <div
            id="pdf-container"
            className="
            relative
            bg-white
            shadow-lg
            rounded-xl
            inline-block
            max-w-full
            "
          >
            <PDFViewer file={doc.fileUrl} onPagesRendered={setPagesInfo}/>

            <CanvasEditor
              documentId={doc.id}
              tool={tool}
              mode={mode}
              pagesInfo={pagesInfo}
              onReady={(fn) => setSaveFn(() => fn)}
            />
          </div>
        </div>
      </div>

      {/* TOOLBAR */}
      <Toolbar
        tool={tool}
        setTool={setTool}
        mode={mode}
        setMode={setMode}
        onSave={saveFn}
      />

    </div>
  )
}