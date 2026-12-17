'use client'

import { useEffect, useState } from 'react'
import { Upload, FileText, AlertCircle } from 'lucide-react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import Swal from 'sweetalert2'

// PDF Viewer dinámico
const PDFViewer = dynamic(() => import('@/components/PDFViewer'), {
  ssr: false,
})

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // LIBERAR MEMORIA DE LA VISTA PREVIA
  useEffect(() => {

    return () => {

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }

    }

  }, [previewUrl])

  const toast = Swal.mixin({
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 2500,
    timerProgressBar: true,
  })

  // VALIDAR PDF
  function validateFile(selectedFile: File) {

    const isPDF =
      selectedFile.type === 'application/pdf' ||
      selectedFile.name
        .toLowerCase()
        .endsWith('.pdf')

    const maxSize = 20 * 1024 * 1024

    if (!isPDF) {

      setError('Solo se permiten archivos PDF.')

      setFile(null)
      setPreviewUrl(null)

      return false
    }

    if (selectedFile.size === 0) {

      setError('El archivo seleccionado está vacío.')

      setFile(null)
      setPreviewUrl(null)

      return false
    }

    if (selectedFile.size > maxSize) {

      setError('El archivo supera el tamaño máximo de 20 MB.')

      setFile(null)
      setPreviewUrl(null)

      return false
    }

    setError(null)

    setPreviewUrl(URL.createObjectURL(selectedFile))

    return true
  }

  // SUBIR DOCUMENTO
  async function handleUpload() {

  if (!file || loading) return

  setLoading(true)
  setError(null)

  try {
    // PREPARAR ARCHIVO

    const formData = new FormData()

    formData.append('file', file)

    // SUBIR Y REGISTRAR DOCUMENTO
    const response = await fetch(
      '/api/upload',
      {
        method: 'POST',
        body: formData,
      }
    )

    const result = await response.json()

    // DOCUMENTO DUPLICADO
    if (
      response.status === 409 &&
      result.code === 'DOCUMENT_ALREADY_EXISTS'
    ) {
      await Swal.fire({
        icon: 'warning',
        iconColor: '#f59e0b',

        title: 'Documento ya cargado',

        text: `Ya tienes un documento llamado "${file.name}" registrado en tu cuenta. Puedes utilizar el existente o cambiar el nombre del archivo.`,

        confirmButtonText: 'Entendido',
        confirmButtonColor: '#3b82f6',
      })

      return
    }

    if (!response.ok) {
      throw new Error(
        result.error ||
        'No fue posible cargar el documento.'
      )
    }

    await toast.fire({
      icon: 'success',
      iconColor: '#22c55e',
      title: 'Documento subido correctamente',
    })

    // LIMPIAR FORMULARIO

    setFile(null)
    setPreviewUrl(null)
    setError(null)

  } catch (error) {

    console.error(
      'ERROR SUBIENDO DOCUMENTO:',
      error
    )

    await Swal.fire({
      icon: 'error',
      iconColor: '#ef4444',

      title: 'Error al subir documento',

      text:
        error instanceof Error
          ? error.message
          : 'Ocurrió un error inesperado.',

      confirmButtonText: 'Entendido',
      confirmButtonColor: '#3b82f6',
    })

  } finally {
    setLoading(false)
  }
}

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">

      <div className="bg-white rounded-xl shadow-lg p-8 w-full max-w-md">

        {/* VOLVER */}
        <Link href="/" className="text-sm text-blue-600 mb-4 inline-block">
          ← Volver al dashboard
        </Link>

        <h1 className="text-xl font-bold text-gray-800 mb-6 text-center">
          Subir documento PDF
        </h1>

        {/* DROP AREA */}
        <label
          className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-lg p-6 cursor-pointer hover:border-blue-400 transition text-center overflow-hidden"
          onDrop={(e) => {
            e.preventDefault()
            const droppedFile = e.dataTransfer.files[0]

            if (droppedFile && validateFile(droppedFile)) {
              setFile(droppedFile)
            }
          }}
          onDragOver={(e) => e.preventDefault()}
        >
          
          {/* CONTENIDO DINÁMICO */}
          {previewUrl ? (

            <>
              {/* PREVIEW */}
              <div className="w-full h-52 overflow-hidden bg-gray-50 rounded-md mb-3">
                <div className="scale-[0.4] origin-top-left pointer-events-none">
                  <PDFViewer file={previewUrl} preview/>
                </div>
              </div>

              {/* NOMBRE */}
              <div className="flex flex-col items-center">
                <FileText size={18} className="text-blue-500 mb-1" />
                <span className="text-sm font-medium text-gray-700">
                  {file?.name}
                </span>
              </div>
            </>

          ) : (

            <>
              <Upload size={35} className="text-gray-400 mb-2" />
              <span className="text-sm text-gray-500">
                Arrastra tu archivo o haz clic para seleccionar
              </span>
            </>

          )}

          <input
            type="file"
            hidden
            accept=".pdf"
            onChange={(e) => {
              const selected = e.target.files?.[0]

              if (selected && validateFile(selected)) {
                setFile(selected)
              }
            }}
          />
        </label>

        {/* ERROR */}
        {error && (
          <div className="flex items-center gap-2 text-red-600 text-sm mt-3">
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {/* INFO */}
        <p className="text-xs text-gray-500 mt-2 text-center">
          Formato admitido: PDF. Tamaño máximo: 20 MB.
        </p>

        {/* BOTÓN */}
        <button
          onClick={handleUpload}
          disabled={!file || loading}
          className="mt-6 w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition disabled:bg-gray-400"
        >
          {loading ? 'Subiendo...' : 'Subir documento'}
        </button>

      </div>
    </div>
  )
}