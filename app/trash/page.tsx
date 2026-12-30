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

type TrashedDocument = {
  id: string
  name: string
  deletedAt: string
  roomCount: number
}

type TrashFilter = 'all' | 'documents' | 'rooms'

const RETENTION_DAYS = 30

export default function TrashPage() {

    const router = useRouter()

    const {
        data: session,
        status,
    } = useSession()

    const [rooms, setRooms] = useState<TrashedRoom[]>([])
    const [documents, setDocuments] = useState<TrashedDocument[]>([])
    const [filter, setFilter] = useState<TrashFilter>('all')
    const [loading, setLoading] = useState(true)
    const [processingId, setProcessingId] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [currentTime, setCurrentTime] = useState<number | null>(null)

    useEffect(() => {
        const updateTime = () => {
            setCurrentTime(Date.now())
        }

        const timer = window.setInterval(updateTime, 60_000)

        updateTime()

        return () => {
            window.clearInterval(timer)
        }
    }, [])

    // =====================================
    // DÍAS RESTANTES
    // =====================================

    function getRemainingDays(deletedAt: string) {
        if (currentTime === null) return null

        const deletedTime = new Date(deletedAt).getTime()

        if (!Number.isFinite(deletedTime)) return null

        const expiration =
            deletedTime +
            RETENTION_DAYS * 24 * 60 * 60 * 1000

        return Math.max(
            0,
            Math.ceil(
            (expiration - currentTime) /
            (24 * 60 * 60 * 1000)
            )
        )
    }

    // =====================================
    // CARGAR PAPELERA
    // =====================================

    const loadTrash = useCallback(async (
        showLoading = true
        ) => {

        if (showLoading) {
            setLoading(true)
        }

        setError(null)

        try {
            const res = await fetch('/api/trash', {
            cache: 'no-store',
            })

            const result = await res.json()

            if (!res.ok) {
            throw new Error(
                result.error ||
                'No fue posible cargar la papelera.'
            )
            }

            if (
            !result ||
            !Array.isArray(result.documents) ||
            !Array.isArray(result.rooms)
            ) {
            throw new Error(
                'La respuesta del servidor no es válida.'
            )
            }

            setDocuments(result.documents)
            setRooms(result.rooms)

        } catch (error) {
            console.error(
            'ERROR CARGANDO PAPELERA:',
            error
            )

            setDocuments([])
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

        const timer = window.setTimeout(() => {
        void loadTrash()
        }, 0)

        return () => {
        window.clearTimeout(timer)
        }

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

    async function restoreDocument(doc: TrashedDocument) {
        const confirmation = await Swal.fire({
            icon: 'question',
            title: '¿Restaurar documento?',
            text:
            'El documento volverá al Dashboard con sus salas activas. Las salas eliminadas individualmente permanecerán en la papelera.',
            showCancelButton: true,
            confirmButtonText: 'Restaurar',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#3b82f6',
        })

        if (!confirmation.isConfirmed) return

        setProcessingId(doc.id)

        try {
            const res = await fetch(
            `/api/trash/documents/${doc.id}/restore`,
            {
                method: 'POST',
            }
            )

            const result = await res.json()

            if (!res.ok) {
            throw new Error(
                result.error ||
                'No fue posible restaurar el documento.'
            )
            }

            setDocuments(prev =>
            prev.filter(item => item.id !== doc.id)
            )

            await Swal.fire({
            icon: 'success',
            title: 'Documento restaurado',
            text:
                'El documento volvió correctamente al Dashboard.',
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
            })

        } finally {
            setProcessingId(null)
        }
    }

    // =====================================
    // ELIMINAR DOCUMENTO DEFINITIVAMENTE
    // =====================================

    async function permanentlyDeleteDocument(
        doc: TrashedDocument
    ) {
        const confirmation = await Swal.fire({
            icon: 'warning',
            iconColor: '#ef4444',

            title: 'Eliminar documento definitivamente',

            html: `
            <p>
                Se eliminará permanentemente el documento
                y toda su información relacionada.
            </p>

            <p class="font-semibold mt-3">
                Esta acción no se puede deshacer.
            </p>

            <p class="mt-3">
                Escribe ELIMINAR para confirmar:
            </p>
            `,

            input: 'text',
            inputPlaceholder: 'ELIMINAR',

            showCancelButton: true,

            confirmButtonText:
            'Eliminar definitivamente',

            cancelButtonText: 'Cancelar',

            confirmButtonColor: '#ef4444',

            allowOutsideClick: false,

            preConfirm: value => {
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

        setProcessingId(doc.id)

        try {
            const res = await fetch(
            `/api/trash/documents/${doc.id}`,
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
                'No fue posible eliminar el documento.'
            )
            }

            setDocuments(prev =>
            prev.filter(item => item.id !== doc.id)
            )

            await Swal.fire({
            icon: 'success',
            title: 'Documento eliminado',
            text:
                'El documento fue eliminado definitivamente.',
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
    // FILTROS
    // =====================================

    const showDocuments =
    filter === 'all' ||
    filter === 'documents'

    const showRooms =
    filter === 'all' ||
    filter === 'rooms'

    const hasResults =
    (showDocuments && documents.length > 0) ||
    (showRooms && rooms.length > 0)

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
                        <ArrowLeft size={31} />
                    </button>

                    <div className="flex items-center gap-3">

                        <div>
                            <h1 className="text-xl sm:text-2xl font-bold text-gray-800">
                                Papelera de reciclaje
                            </h1>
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
                            Los documentos y las salas eliminados
                            podrán recuperarse durante un periodo
                            de 30 días. Después de ese plazo,
                            ya no podrán restaurarse.
                        </p>

                    </div>
                </div>
                {/* FILTROS */}
                <div className="bg-white rounded-xl shadow-sm border p-4 mb-6">

                    <div className="flex flex-wrap items-center gap-2">

                        {[
                            { value: 'all', label: 'Todos' },
                            { value: 'documents', label: 'Documentos' },
                            { value: 'rooms', label: 'Salas' },
                        ].map(item => (

                            <button
                                key={item.value}
                                type="button"
                                onClick={() =>
                                    setFilter(item.value as TrashFilter)
                                }
                                className={`
                                    px-5 py-2.5 rounded-lg text-sm font-semibold transition
                                    ${
                                        filter === item.value
                                        ? 'bg-blue-600 text-white shadow-sm'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                    }
                                `}
                            >
                                {item.label}
                            </button>
                        ))}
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
                {!error && !hasResults && (
                    <div className="bg-white rounded-2xl shadow-sm border p-12 text-center">

                        <Trash2
                        size={55}
                        className="text-gray-300 mx-auto mb-4"
                        />

                        <h2 className="text-xl font-bold text-gray-800 mb-2">
                        La papelera está vacía
                        </h2>

                        <p className="text-gray-500">
                        No hay elementos disponibles en esta categoría.
                        </p>

                    </div>
                )}

                {/* DOCUMENTOS ELIMINADOS */}
                {showDocuments && documents.length > 0 && (

                <section className="mb-8">

                    <h2 className="text-lg font-bold text-gray-800 mb-4">
                    Documentos eliminados
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                    {documents.map(doc => (

                        <div
                        key={doc.id}
                        className="bg-white rounded-xl shadow-sm border p-5"
                        >

                        {/* INFORMACIÓN */}
                        <div className="flex items-start gap-3 mb-5">

                            <div className="bg-blue-100 text-blue-600 p-3 rounded-lg shrink-0">
                            <FileText size={22} />
                            </div>

                            <div className="min-w-0">

                            <h3 className="font-semibold text-gray-800 break-words">
                                {doc.name}
                            </h3>

                            <p className="text-xs text-gray-500 mt-1">
                                {doc.roomCount}{' '}
                                {doc.roomCount === 1
                                ? 'sala relacionada'
                                : 'salas relacionadas'}
                            </p>

                            </div>

                        </div>

                        {/* DÍAS RESTANTES */}
                        <div className="mb-4">

                            <span className="bg-amber-100 text-amber-700 text-xs px-3 py-1 rounded-full">
                            {currentTime === null
                                ? 'Calculando días...'
                                : getRemainingDays(doc.deletedAt) === null
                                ? 'Fecha no disponible'
                                : getRemainingDays(doc.deletedAt) === 0
                                ? 'Periodo vencido'
                                : `${getRemainingDays(doc.deletedAt)} días restantes`
                            }
                            </span>

                        </div>

                        {/* FECHA */}
                        <p className="text-xs text-gray-500 mb-5">
                            Eliminado el:{' '}
                            {new Date(doc.deletedAt).toLocaleString(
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
                                disabled={
                                    processingId !== null ||
                                    getRemainingDays(doc.deletedAt) === 0
                                }
                                onClick={() => void restoreDocument(doc)}
                                className="
                                    flex-1
                                    inline-flex
                                    items-center
                                    justify-center
                                    gap-2
                                    bg-blue-100
                                    text-blue-700
                                    hover:bg-blue-200
                                    rounded-lg
                                    px-4
                                    py-3
                                    text-sm
                                    font-semibold
                                    transition
                                    disabled:opacity-50
                                    disabled:cursor-not-allowed
                                "
                                >
                                <RotateCcw size={16} />
                                Restaurar
                            </button>

                            <button
                                type="button"
                                disabled={processingId !== null}
                                onClick={() => void permanentlyDeleteDocument(doc)}
                                className="
                                    flex-1
                                    inline-flex
                                    items-center
                                    justify-center
                                    gap-2
                                    bg-red-100
                                    text-red-700
                                    hover:bg-red-200
                                    rounded-lg
                                    px-4
                                    py-3
                                    text-sm
                                    font-semibold
                                    transition
                                    disabled:opacity-50
                                    disabled:cursor-not-allowed
                                "
                                >
                                <Trash2 size={16} />
                                Eliminar
                            </button>

                        </div>

                        </div>

                    ))}

                    </div>

                </section>

                )}

                {/* SALAS ELIMINADAS */}
                {showRooms && rooms.length > 0 && (

                <section>

                    <h2 className="text-lg font-bold text-gray-800 mb-4">
                    Salas eliminadas
                    </h2>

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
                            {currentTime === null
                                ? 'Calculando días...'
                                : getRemainingDays(room.deletedAt) === null
                                ? 'Fecha no disponible'
                                : getRemainingDays(room.deletedAt) === 0
                                ? 'Periodo vencido'
                                : `${getRemainingDays(room.deletedAt)} días restantes`
                            }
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
                        disabled={
                            processingId !== null ||
                            getRemainingDays(room.deletedAt) === 0
                        }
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
                            className="
                                flex-1
                                inline-flex
                                items-center
                                justify-center
                                gap-2
                                bg-red-100
                                text-red-700
                                hover:bg-red-200
                                rounded-lg
                                px-4
                                py-3
                                text-sm
                                font-semibold
                                transition
                                disabled:opacity-50
                            "
                            >
                            <Trash2 size={16} />
                            Eliminar
                        </button>

                    </div>

                    </div>
                ))}

                    </div>

                </section>

                )}

            </main>
        </div>
    )
}