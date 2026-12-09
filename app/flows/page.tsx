'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, Copy, Trash2, SearchX, QrCode} from 'lucide-react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import QRCode from 'qrcode'

type FlowType = {
  id: string
  name: string
  rooms: {    
    id: string    
    link: string  
  }[]
  items: {
    room: {
      id: string
      link: string
      document: {
        name: string
      }
    }
  }[]
}

export default function FlowsPage() {
  const [flows, setFlows] = useState<FlowType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const { data: session, status } = useSession()
  const router = useRouter()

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

    if (
      session.user.role !== 'ADMIN' &&
      session.user.role !== 'MANAGER'
    ) {

      router.push('/unauthorized')

      return

    }

  }, [
    session,
    status,
    router,
  ])
  
  useEffect(() => {

    if (status !== 'authenticated') {
      return
    }

    if (
      session?.user.role !== 'ADMIN' &&
      session?.user.role !== 'MANAGER'
    ) {
      return
    }

    const loadFlows = async () => {

      try {

        const res = await fetch('/api/flows')

        if (!res.ok) {
          throw new Error()
        }

        const data =
          await res.json()

        setFlows(data)

      } catch (err) {

        console.error(err)

        setError(
          'No se pudieron cargar los flows'
        )

      } finally {

        setLoading(false)

      }

    }

    loadFlows()

  }, [
    session,
    status,
  ])
  
  const filteredFlows = flows.filter(flow =>
    flow.name
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 flex-col">
        <p className="text-gray-600 mb-3 font-medium">
          Cargando flows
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

  if (error) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

async function deleteFlow(id: string) {

  const result = await Swal.fire({
    title: '¿Eliminar Flow?',
    text: 'Esta acción no se puede deshacer.',
    icon: 'warning',
    iconColor: '#5284f1',
    showCancelButton: true,
    confirmButtonText: 'Eliminar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#ef4444',
    cancelButtonColor: '#64748b',
  })

  if (!result.isConfirmed) return

  const res = await fetch(
    `/api/flows/${id}`,
    {
      method: 'DELETE',
    }
  )

  if (!res.ok) {

    await Swal.fire({
      icon: 'error',
      iconColor: '#ef4444',
      title: 'Error',
      text: 'No fue posible eliminar el flow.',
      confirmButtonColor: '#3b82f6',
    })

    return
  }

  setFlows(prev =>
    prev.filter(flow => flow.id !== id)
  )

  await Swal.fire({
    icon: 'success',
    iconColor: '#22c55e',
    title: 'Flow eliminado',
    text: 'El flow fue eliminado correctamente.',
    timer: 1500,
    showConfirmButton: false,
  })

}

async function generateLink(
  flowId: string
) {

  try {

    const res = await fetch(
      `/api/flows/${flowId}/generate-link`,
      {
        method: 'POST',
      }
    )

    if (!res.ok) {
      throw new Error()
    }

    const data = await res.json()

    await navigator.clipboard.writeText(
      `${window.location.origin}/flow-room/${data.link}`
    )

    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      iconColor: '#22c55e',
      title: 'Link copiado',
      timer: 2000,
      showConfirmButton: false,
    })

  } catch {

    Swal.fire({
      icon: 'error',
      iconColor: '#ef4444',
      title: 'Error',
      text: 'No fue posible generar el enlace.',
      confirmButtonColor: '#3b82f6',
    })

  }

}

async function downloadQr(flow: FlowType) {
  try {
    const roomLink = flow.rooms?.[0]?.link
    
    if (!roomLink) {
      Swal.fire({
        icon: 'warning',
        title: 'Flow sin enlace',
        text: 'Este flow no tiene una sala asociada.',
      })
      return
    }

    const url = `${window.location.origin}/flow-room/${roomLink}`
    const dataUrl = await QRCode.toDataURL(url)
    const a = document.createElement('a')

    a.href = dataUrl
    a.download = `${flow.name}-qr.png`

    document.body.appendChild(a)

    a.click()

    document.body.removeChild(a)

    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: 'QR descargado',
      timer: 1500,
      showConfirmButton: false
    })
  } catch (error) {
    console.error(error)

    Swal.fire({
      icon: 'error',
      title: 'Error',
      text: 'No fue posible generar el QR.'
    })
  }
}

  return (
    <div className="min-h-screen bg-gray-100 overflow-x-hidden">
      {/* HEADER */}
      <header className="sticky top-0 z-50 bg-white border-b shadow-sm px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center gap-3">
          <Link href="/" className="text-gray-600 hover:text-black">
            <ArrowLeft size={35} />
          </Link>
          <h1 className="font-bold text-2xl whitespace-nowrap text-gray-800">
            Gestor de Flows
          </h1>
          <input
            type="text"
            placeholder="Buscar flow..."
            value={search}
            onChange={(e) =>
              setSearch(e.target.value)
            }
            className="
              w-full
              md:flex-1
              bg-gray-50
              border
              border-slate-300
              rounded-lg
              px-4
              py-2
              text-black
              focus:outline-none
              focus:ring-2
              focus:ring-blue-500
            "
          />
          <Link href="/flows/new"
            className="
            w-full
            md:w-auto
            text-center
            bg-blue-200
            text-blue-600
            px-4
            py-2
            rounded-lg
            hover:bg-blue-300
            transition
            "
          >
            + Nuevo Flow
          </Link>
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-3 sm:p-6">
        {flows.length === 0 ? (

          <div className="bg-white rounded-xl shadow-md p-8 text-center">
            <p className="text-gray-500">
              Crea tu primer Flow agrupando varias salas.
            </p>
          </div>

        ) : filteredFlows.length === 0 ? (

          <div
            className="
              bg-white
              rounded-xl
              shadow-md
              p-6 sm:p-12
              text-center
            "
          >

            <div className="flex justify-center mb-4">
                <SearchX size={70} className="text-gray-400"/>
              </div>

            <h2 className="text-xl font-semibold text-gray-800">
              No se encontraron flows
            </h2>

            <p className="text-gray-500 mt-2">
              Prueba con otro término de búsqueda.
            </p>

          </div>

        ) : (

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredFlows.map((flow) => (
              <div
                key={flow.id}
                className="bg-white rounded-xl shadow-md hover:shadow-lg transition border p-5"
              >
                <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="font-semibold text-lg text-gray-800 break-words">
                  {flow.name}
                </h2>
                <span className="shrink-0 px-2 py-1 rounded-full bg-blue-100 text-blue-700 text-xs font-medium">
                  {flow.items.length} sala
                  {flow.items.length !== 1 ? 's' : ''}
                </span>
              </div>
                <div className="space-y-2 mt-3 max-h-52 overflow-auto">
                  {flow.items.slice(0, 4).map((item) => (
                    <div
                      key={item.room.id}
                      className="bg-gray-50 border rounded-lg px-3 py-2"
                    >
                      <p className="text-sm font-medium text-gray-700">
                        {item.room.document.name}
                      </p>

                      <p className="text-xs text-gray-400">
                        Sala: {item.room.link.slice(0, 36)}
                      </p>
                    </div>
                  ))}
                  {/* BOTONES */}
                  <div className="grid grid-cols-4 gap-2">
                    {/* ABRIR */}
                    <Link href={`/flow-room/${flow.rooms[0]?.link}`} 
                      className="flex items-center justify-center h-10 rounded bg-purple-100 text-purple-600 hover:bg-purple-200 transition">
                      <ExternalLink size={16} />
                    </Link>
                    {/* COPIAR */}
                    <button
                      onClick={() => generateLink(flow.id)}
                      className="flex items-center justify-center h-10 rounded bg-blue-100 text-blue-600 hover:bg-blue-200 transition"
                      title="Copiar link"
                    >
                      <Copy size={16} />
                    </button>
                    {/* QR */}
                    <button
                      onClick={() => downloadQr(flow)}
                      className="
                      flex
                      items-center
                      justify-center
                      h-10
                      rounded
                      bg-green-100
                      text-green-600
                      hover:bg-green-200
                      transition
                      "
                      title="Descargar QR"
                      >

                      <QrCode size={16} />

                    </button>
                    {/* ELIMINAR */}
                    <button onClick={() => deleteFlow(flow.id)}
                      className="flex items-center justify-center h-10 rounded bg-red-100 text-red-600 hover:bg-red-200 transition">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}