'use client'

import { useEffect, useRef, useState } from 'react'
import * as fabric from 'fabric'
import Swal from 'sweetalert2'
import type { TPointerEventInfo, TPointerEvent } from 'fabric'

type FieldFromDB = {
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

type FabricRectWithType = fabric.Rect & {
  fieldType?: 'text' | 'signature' | 'number'
  fieldId?: string
}

type Props = {
  documentId: string
  tool: 'text' | 'signature' | 'number'
  mode: 'edit' | 'preview'
  
  pagesInfo: {
    pageNumber: number
    pdfWidth: number
    pdfHeight: number  
    renderWidth: number
    renderHeight: number
  }[]

  onReady: (saveFn: () => void) => void
}

const toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  timer: 2000,
  timerProgressBar: true,
})

export default function CanvasEditor({
  documentId,
  tool,
  mode,
  pagesInfo,
  onReady,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fabricRef = useRef<fabric.Canvas | null>(null)

  const toolRef = useRef(tool)
  const modeRef = useRef(mode)
  const pagesInfoRef = useRef(pagesInfo)

  useEffect(() => {
    toolRef.current = tool
    updateVisibility()
  }, [tool])

  useEffect(() => {
    modeRef.current = mode
    updateVisibility()
  }, [mode])

  useEffect(() => {
    pagesInfoRef.current = pagesInfo
  }, [pagesInfo])

  const fieldsLoadedRef = useRef(false)

useEffect(() => {

 const canvas = fabricRef.current

 if (!canvas) return

 if (pagesInfo.length === 0) return

 if (fieldsLoadedRef.current) return

 fieldsLoadedRef.current = true

 loadFields(canvas)

}, [pagesInfo])

  const [saveStatus, setSaveStatus] = useState<
    'saved' | 'saving' | 'pending' | 'error'
  >('saved')

  const [showSaveBanner, setShowSaveBanner] = useState(false)

  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // VISIBILIDAD
  function updateVisibility() {
    const canvas = fabricRef.current
    if (!canvas) return

    canvas.getObjects().forEach((obj) => {
      const o = obj as FabricRectWithType

      if (modeRef.current === 'preview') {
        o.visible = true
        o.selectable = false
        o.evented = false
      } else {
        const match = o.fieldType === toolRef.current
        o.visible = match
        o.selectable = match
        o.evented = match
      }
    })

    canvas.renderAll()
  }

  // CREAR CAMPO
  function createRect(
    x: number,
    y: number,
    w: number,
    h: number,
    type: 'text' | 'signature' | 'number'
  ) {
    const rect = new fabric.Rect({
      left: x,
      top: y,
      originX: 'left',
      originY: 'top',
      width: w,
      height: h,
      scaleX: 1,
      scaleY: 1,
      fill: 'transparent',
      stroke: type === 'signature' ? '#e11d48' : type === 'number' ? '#f59e0b' : '#2563eb',
      strokeWidth: 2,
      cornerSize: 8,
      transparentCorners: false,
      cornerColor: '#6366f1',
    }) as FabricRectWithType

    rect.fieldType = type
    rect.setControlsVisibility({ mtr: false })

    return rect
  }

  // CARGAR CAMPOS
  async function loadFields(canvas: fabric.Canvas) {
    const res = await fetch(`/api/documents/${documentId}`)
    if (!res.ok) return

    const data: { fields: FieldFromDB[] } = await res.json()

    data.fields.forEach((f) => {

    const pageInfo = pagesInfoRef.current.find(
      p => p.pageNumber === (f.page || 1)
    )

  if (!pageInfo) return

  const renderWidth = pageInfo.renderWidth

  let accumulatedTop = 0

  for (const page of pagesInfoRef.current) {
    if (page.pageNumber < (f.page || 1)) {
      accumulatedTop += page.renderHeight
    }
  }

  const x =
  (f.xRatio ?? 0) *
  renderWidth

  const y =
  accumulatedTop +
  (
   (f.yRatio ?? 0) *
   pageInfo.renderHeight
  )

  const width =
  (f.widthRatio ?? 0) *
  renderWidth

  const height =
  (f.heightRatio ?? 0) *
  pageInfo.renderHeight

  const rect = createRect(
    x,
    y,
    width,
    height,
    f.type || 'text'
  )
  rect.fieldId = f.id
  canvas.add(rect)

})

    updateVisibility()
  }

  // GUARDAR
  async function saveFields(showAlert = false) {
    const canvas = fabricRef.current
    if (!canvas) return

    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current)
      bannerTimerRef.current = null
    }

    setShowSaveBanner(true)
    setSaveStatus('saving')

    const canvasWidth = canvas.getWidth()
    const canvasHeight = canvas.getHeight()
    const fields = canvas.getObjects().map((obj) => {
      const o = obj as FabricRectWithType
      const bounds = o.getBoundingRect()

      let pageNumber = 1
      let localY = bounds.top

      let currentPageInfo:
        (typeof pagesInfo)[number]
        | undefined
    
      let currentPageRenderWidth = canvasWidth
      let currentPageRenderHeight = canvasHeight
      let accumulatedTop = 0

      for (const page of pagesInfoRef.current) {
        const pageTop =
          accumulatedTop

        const pageBottom =
          accumulatedTop +
          page.renderHeight

        if (
          bounds.top >= pageTop &&
          bounds.top < pageBottom
        ) {
          pageNumber = page.pageNumber

          localY =
            bounds.top -
            pageTop

          currentPageInfo = page

          currentPageRenderWidth = page.renderWidth

          currentPageRenderHeight = page.renderHeight

          break
        }

        accumulatedTop +=
          page.renderHeight
      }

      return {
        id: o.fieldId,
        x: bounds.left,
        y: bounds.top,
        width: bounds.width,
        height: bounds.height,
        xRatio: bounds.left / currentPageRenderWidth,
        yRatio: localY / currentPageRenderHeight,
        widthRatio: (o.width! * o.scaleX!) / currentPageRenderWidth,
        heightRatio:
        (o.height! * o.scaleY!) /
        currentPageRenderHeight,

        page: pageNumber,

        pageWidth:
          currentPageInfo?.pdfWidth,

        pageHeight:
          currentPageInfo?.pdfHeight,

        type:
          o.fieldType || 'text',
      }
    })

    try {
      const response = await fetch('/api/fields', {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          documentId,
          fields,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(
          result.error ||
          'Ocurrió un error al guardar la plantilla.'
        )
      }

      setSaveStatus('saved')

      bannerTimerRef.current = setTimeout(() => {
        setShowSaveBanner(false)
        bannerTimerRef.current = null
      }, 3000)

      if (showAlert) {
        await toast.fire({
          icon: 'success',
          iconColor: '#22c55e',
          title: 'Campos guardados correctamente',
        })
      }

    } catch (error) {
      setSaveStatus('error')

      await Swal.fire({
        icon: 'error',
        iconColor: '#ef4444',
        title: 'No fue posible guardar los campos',
        text:
          error instanceof Error
            ? error.message
            : 'Ocurrió un error inesperado.',
        confirmButtonText: 'Entendido',
        confirmButtonColor: '#3b82f6',
      })
    }
  }

  useEffect(() => {
    if (!canvasRef.current) return

    const container = document.getElementById('pdf-container')
    if (!container) return

    const canvas = new fabric.Canvas(canvasRef.current, {
      width: container.clientWidth,
      height: container.clientHeight,
    })

    canvas.allowTouchScrolling = true
    fabricRef.current = canvas

    

    canvas.on('object:modified', () => {
        saveFields()
    })

    // CLICK
    canvas.on('mouse:down', (opt: TPointerEventInfo<TPointerEvent>) => {
      if (modeRef.current === 'preview') return
      if (!opt.e) return
      if (opt.target) return

      const event = opt.e as PointerEvent
      const rectBounds = canvas.upperCanvasEl.getBoundingClientRect()

      const scaleX = canvas.getWidth() / rectBounds.width
      const scaleY = canvas.getHeight() / rectBounds.height

      const x = (event.clientX - rectBounds.left) * scaleX
      const y = (event.clientY - rectBounds.top) * scaleY

      const width =
        toolRef.current === 'signature'
          ? 200
          : 150

      const height =
        toolRef.current === 'signature'
          ? 70
          : 30

      const newRect = createRect(
        x,
        y,
        width,
        height,
        toolRef.current
      )

      canvas.add(newRect)
      canvas.setActiveObject(newRect)
        saveFields()
    })

    // DELETE
    const handleDelete = (e: KeyboardEvent) => {
      if (e.key === 'Backspace') {
        const active = canvas.getActiveObject()
        if (active) {
          canvas.remove(active)
          canvas.discardActiveObject()
          canvas.requestRenderAll()
          saveFields()
        }
      }
    }

    window.addEventListener('keydown', handleDelete)

    // RESIZE
    const observer = new ResizeObserver(() => {
      canvas.setDimensions({
        width: container.clientWidth,
        height: container.clientHeight,
      })

      canvas.renderAll()
    })

    observer.observe(container)

    requestAnimationFrame(() => {
      onReady(saveFields)
    })

    return () => {
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current)
        bannerTimerRef.current = null
      }

      observer.disconnect()
      window.removeEventListener('keydown', handleDelete)
      canvas.dispose()
    }
  }, [documentId])

  return (
    <div className="absolute top-0 left-0 w-full h-full z-20 pointer-events-none">

      <canvas
        ref={canvasRef}
        className="pointer-events-auto"
      />

      {showSaveBanner && (
        <div
          role="status"
          aria-live="polite"
          className="
            fixed
            bottom-20
            right-4
            z-[60]
            bg-white
            border
            shadow-lg
            rounded-full
            px-4
            py-2
            text-xs
            font-semibold
            flex
            items-center
            gap-2
            border-gray-300
            text-gray-700
          "
        >
          <span
            className={`w-2 h-2 rounded-full ${
              saveStatus === 'saved'
                ? 'bg-green-500'
                : saveStatus === 'saving'
                  ? 'bg-blue-500 animate-pulse'
                  : saveStatus === 'pending'
                    ? 'bg-amber-500'
                    : 'bg-red-500'
            }`}
          />

          {saveStatus === 'saved' && 'Cambios guardados'}
          {saveStatus === 'saving' && 'Guardando cambios...'}
          {saveStatus === 'pending' && 'Cambios pendientes'}
          {saveStatus === 'error' && 'Error al guardar'}
        </div>
      )}
    </div>
  )
}
