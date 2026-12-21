'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { ArrowLeft, Trash2, RotateCcw, FileText, Clock3, } from 'lucide-react'
import Swal from 'sweetalert2'

type TrashedRoom = {
  id: string
  link: string
  documentName: string
  deletedAt: string
  isCompleted: boolean
}

const RETENTION_DAYS = 30

export default function TrashPage() {

    const router = useRouter()

    const {
        data: session,
        status,
    } = useSession()

    const [rooms, setRooms] = useState<TrashedRoom[]>([])

    const [loading, setLoading] = useState(true)
  
    const [processingId, setProcessingId] = useState<string | null>(null)

    const [error, setError] = useState<string | null>(null)
    
    // =====================================
    // DÍAS RESTANTES
    // =====================================

    function getRemainingDays(deletedAt: string) {
        const deletedDate = new Date(deletedAt)

        const expiration =
        deletedDate.getTime() +
        RETENTION_DAYS * 24 * 60 * 60 * 1000

        const remaining = expiration - Date.now()

        return Math.max(
        0,
        Math.ceil(remaining / (24 * 60 * 60 * 1000))
        )
    }

    // =====================================
    // CARGAR PAPELERA
    // =====================================

    const loadTrash = useCallback(async () => {
        setLoading(true)
        setError(null)

        try {
        const res = await fetch('/api/trash', {
            cache: 'no-store',
        })

        if (!res.ok) {
            throw new Error(
            'No fue posible cargar la papelera.'
            )
        }

        const result = await res.json()

        if (!Array.isArray(result)) {
            throw new Error(
            'La respuesta del servidor no es válida.'
            )
        }

        setRooms(result)

        } catch (error) {
        console.error('ERROR CARGANDO PAPELERA:', error)
        setRooms([])
        
        setError(
            error instanceof Error
            ? error.message
            : 'Ocurrió un error inesperado.'
        )

        } finally {
        setLoading(false)
        }
    }, [])

    // =====================================
    // VALIDAR SESIÓN
    // =====================================

    useEffect(() => {
        if (status === 'loading') return

        if (!session) {
        router.replace(
            `/login?redirect=${encodeURIComponent('/trash')}`
        )
        return
        }

        if (
        session.user.role !== 'ADMIN' &&
        session.user.role !== 'MANAGER'
        ) {
        router.replace('/unauthorized')
        return
        }

        void loadTrash()

    }, [session, status, router, loadTrash])

    // =====================================
    // RESTAURAR SALA
    // =====================================

    async function restoreRoom(room: TrashedRoom) {
        const confirmation = await Swal.fire({
        icon: 'question',
        title: '¿Restaurar sala?',
        text:
            'La sala volverá a aparecer en el Dashboard con sus respuestas y certificado.',
        showCancelButton: true,
        confirmButtonText: 'Restaurar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#3b82f6',
        })

        if (!confirmation.isConfirmed) return

        setProcessingId(room.id)

        try {
        const res = await fetch(
            `/api/trash/${room.id}/restore`,
            {
            method: 'POST',
            }
        )

        const result = await res.json()

        if (!res.ok) {
            throw new Error(
            result.error ||
            'No fue posible restaurar la sala.'
            )
        }

        setRooms(prev =>
            prev.filter(item => item.id !== room.id)
        )

        await Swal.fire({
            icon: 'success',
            title: 'Sala restaurada',
            text: 'La sala se restauró correctamente.',
            timer: 1800,
            showConfirmButton: false,
        })

        } catch (error) {
        await Swal.fire({
            icon: 'error',
            title: 'Error al restaurar',
            text:
            error instanceof Error
                ? error.message
                : 'Ocurrió un error inesperado.',
            confirmButtonColor: '#3b82f6',
        })

        } finally {
        setProcessingId(null)
        }
    }

    // =====================================
    // ELIMINAR DEFINITIVAMENTE
    // =====================================

    async function permanentlyDelete(room: TrashedRoom) {
        const confirmation = await Swal.fire({
        icon: 'warning',
        iconColor: '#ef4444',
        title: 'Eliminar definitivamente',

        html: `
            <p>
            Esta acción eliminará permanentemente
            la sala, sus respuestas, firmas y certificado.
            </p>
            <p class="font-semibold mt-3">
            Escribe ELIMINAR para confirmar:
            </p>
        `,

        input: 'text',
        inputPlaceholder: 'ELIMINAR',
        showCancelButton: true,
        confirmButtonText: 'Eliminar definitivamente',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#ef4444',
        allowOutsideClick: false,

        preConfirm: (value) => {
            if (value !== 'ELIMINAR') {
            Swal.showValidationMessage(
                'Debes escribir exactamente ELIMINAR.'
            )
            return false
            }

            return true
        },
        })

        if (!confirmation.isConfirmed) return

        setProcessingId(room.id)

        try {
        const res = await fetch(
            `/api/trash/${room.id}`,
            {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                confirmation: 'ELIMINAR',
            }),
            }
        )

        const result = await res.json()

        if (!res.ok) {
            throw new Error(
            result.error ||
            'No fue posible eliminar la sala.'
            )
        }

        setRooms(prev =>
            prev.filter(item => item.id !== room.id)
        )

        await Swal.fire({
            icon: 'success',
            title: 'Sala eliminada',
            text: 'La sala fue eliminada definitivamente.',
            timer: 1800,
            showConfirmButton: false,
        })

        } catch (error) {
        await Swal.fire({
            icon: 'error',
            title: 'Error al eliminar',
            text:
            error instanceof Error
                ? error.message
                : 'Ocurrió un error inesperado.',
            confirmButtonColor: '#3b82f6',
        })

        } finally {
        setProcessingId(null)
        }
    }

    // =====================================
    // LOADING
    // =====================================

    if (status === 'loading' || loading) {
        return (
        <div className="min-h-screen bg-gray-100 flex items-center justify-center">
            <p className="text-gray-500">
            Cargando papelera...
            </p>
        </div>
        )
    }

    // =====================================
    // INTERFAZ
    // =====================================

    return (
        <div className="min-h-screen bg-gray-100">

        {/* HEADER */}
        <header className="bg-white border-b shadow-sm">
            <div className="max-w-6xl mx-auto px-4 py-5 flex items-center gap-4">

            <button
                type="button"
                onClick={() => router.push('/')}
                className="text-gray-600 hover:text-black"
                aria-label="Volver al Dashboard"
            >
                <ArrowLeft size={26} />
            </button>

            <div className="flex items-center gap-3">

                <div className="bg-red-100 text-red-600 p-3 rounded-xl">
                <Trash2 size={24} />
                </div>

                <div>
                <h1 className="text-xl sm:text-2xl font-bold text-gray-800">
                    Papelera de reciclaje
                </h1>

                <p className="text-sm text-gray-500">
                    Recupera las salas eliminadas.
                </p>
                </div>

            </div>
            </div>
        </header>

        {/* CONTENIDO */}
        <main className="max-w-6xl mx-auto p-4 sm:p-6">

            {/* INFORMACIÓN */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
            <div className="flex gap-3">

                <Clock3
                size={22}
                className="text-blue-600 shrink-0"
                />

                <p className="text-sm text-blue-800">
                Las salas eliminadas se conservarán
                durante un periodo de 30 días.
                Durante ese tiempo podrás restaurarlas.
                </p>

            </div>
            </div>

            {/* ERROR */}
            {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-5 mb-6">

                <p className="text-sm text-red-700 mb-3">
                {error}
                </p>

                <button
                type="button"
                onClick={() => void loadTrash()}
                className="text-sm font-semibold text-blue-600 hover:underline"
                >
                Reintentar
                </button>

            </div>
            )}

            {/* ESTADO VACÍO */}
            {!error && rooms.length === 0 && (
            <div className="bg-white rounded-2xl shadow-sm border p-12 text-center">

                <Trash2
                size={55}
                className="text-gray-300 mx-auto mb-4"
                />

                <h2 className="text-xl font-bold text-gray-800 mb-2">
                La papelera está vacía
                </h2>

                <p className="text-gray-500">
                No tienes salas eliminadas actualmente.
                </p>

            </div>
            )}

            {/* SALAS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

            {rooms.map(room => (
                <div
                key={room.id}
                className="bg-white rounded-xl shadow-sm border p-5"
                >

                <div className="flex items-start gap-3 mb-5">

                    <div className="bg-gray-100 p-3 rounded-lg text-gray-500">
                    <FileText size={22} />
                    </div>

                    <div className="min-w-0">

                    <h3 className="font-semibold text-gray-800 break-words">
                        {room.documentName}
                    </h3>

                    <p className="text-xs text-gray-400 mt-1 break-all">
                        Sala: {room.link}
                    </p>

                    </div>
                </div>

                {/* ESTADO */}
                <div className="flex flex-wrap gap-2 mb-4">

                    {room.isCompleted && (
                    <span className="bg-blue-100 text-blue-700 text-xs px-3 py-1 rounded-full">
                        Certificada
                    </span>
                    )}

                    <span className="bg-amber-100 text-amber-700 text-xs px-3 py-1 rounded-full">
                    {getRemainingDays(room.deletedAt)} días restantes
                    </span>

                </div>

                <p className="text-xs text-gray-500 mb-5">
                    Eliminada el:{' '}
                    {new Date(room.deletedAt).toLocaleString(
                    'es-CO',
                    {
                        timeZone: 'America/Bogota',
                    }
                    )}
                </p>

                {/* ACCIONES */}
                <div className="flex flex-col sm:flex-row gap-2">

                    <button
                    type="button"
                    disabled={processingId !== null}
                    onClick={() => void restoreRoom(room)}
                    className="flex-1 inline-flex items-center justify-center gap-2 bg-blue-100 text-blue-700 hover:bg-blue-200 rounded-lg px-4 py-3 text-sm font-semibold disabled:opacity-50"
                    >
                    <RotateCcw size={16} />
                    Restaurar
                    </button>

                    <button
                    type="button"
                    disabled={processingId !== null}
                    onClick={() => void permanentlyDelete(room)}
                    className="flex-1 inline-flex items-center justify-center gap-2 bg-red-100 text-red-700 hover:bg-red-200 rounded-lg px-4 py-3 text-sm font-semibold disabled:opacity-50"
                    >
                    <Trash2 size={16} />
                    Eliminar
                    </button>

                </div>

                </div>
            ))}

            </div>

        </main>
        </div>
    )
    }