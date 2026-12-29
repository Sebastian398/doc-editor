'use client'

import Link from 'next/link'
import Swal from 'sweetalert2'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { useSession, signOut } from 'next-auth/react'
import { FileText, ExternalLink, ArrowLeft, LogOut, CheckCircle2, Clock3, Layers3,} from 'lucide-react'

type FlowRoomData = {
    flow: {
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
                isCompleted: boolean

                responses: {
                    id: string  
                }[]

                document: {
                    name: string

                    fields: {
                    id:string
                    }[]
                }
            }
        }[]
    }
}

export default function FlowRoomPage() {
    const [data, setData] = useState<FlowRoomData | null>(null)
    const [error, setError] = useState('')
    const params = useParams()
    const link = params.link as string
    const { data: session, status } = useSession()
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

        async function loadFlow() {

            try {

            const res = await fetch(`/api/flow-room/${link}`)

            if (!res.ok) {throw new Error()}

            const data = await res.json()

            setData(data)

            } catch {

            setError('No fue posible cargar el Flow.')

            }

        }

        if (!link) {
            return
        }

        loadFlow()

    }, [
        link,
        status,
        session,
    ])

  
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
  
    if (!data) {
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
    const totalRooms = data.flow.items.length
    const completedRooms = data.flow.items.filter(item => {
    const totalFields = item.room.document.fields.length
    const responses = item.room.responses.length

    return (
        totalFields > 0 &&
        responses >= totalFields
    )
    }).length

    const pendingRooms = Math.max(
        0,
        totalRooms - completedRooms
    )

    const progress = totalRooms === 0 ? 0 : Math.round(
        (completedRooms / totalRooms) * 100
    )
    return (
        <div className="min-h-screen bg-gray-100">
            <header className="sticky top-0 z-50 bg-white border-b border-slate-200 shadow-sm">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">

                    <div className="flex items-center justify-between gap-4">

                    {/* INFORMACIÓN */}
                    <div className="flex items-center gap-3 min-w-0">

                        {(session?.user?.role === 'ADMIN' ||
                        session?.user?.role === 'MANAGER') && (

                        <Link
                            href="/flows"
                            className="flex items-center justify-center w-10 h-10 rounded-full text-gray-600 hover:text-gray-900 transition shrink-0"
                        >
                            <ArrowLeft size={28} />
                        </Link>
                        )}

                        <div className="min-w-0">

                        <h1 className="text-xl font-bold text-gray-800 break-words">
                            {data.flow.name}
                        </h1>

                        <p className="text-sm text-gray-600 mt-1">
                            Completa todas las salas para finalizar el proceso.
                        </p>

                        </div>
                    </div>

                    {/* CERRAR SESIÓN USER */}
                    {session?.user?.role === 'USER' && (
                        <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-semibold text-sm transition shrink-0"
                        >
                        <LogOut size={18} />

                        <span className="hidden sm:inline">
                            Cerrar sesión
                        </span>
                        </button>
                    )}

                    </div>
                </div>
            </header>
            <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">

                {/* RESUMEN */}
                <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">

                    {/* TOTAL */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex items-center gap-4">

                        <div className="bg-blue-100 text-blue-600 p-3 rounded-xl">
                            <Layers3 size={25} />
                        </div>

                        <div>
                            <p className="text-sm text-slate-500">
                                Documentos del proceso
                            </p>

                            <p className="text-3xl font-bold text-slate-800">
                                {totalRooms}
                            </p>
                        </div>
                    </div>

                    {/* COMPLETADOS */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex items-center gap-4">

                        <div className="bg-green-100 text-green-600 p-3 rounded-xl">
                            <CheckCircle2 size={25} />
                        </div>

                        <div>
                            <p className="text-sm text-slate-500">
                                Completados
                            </p>

                            <p className="text-3xl font-bold text-slate-800">
                                {completedRooms}
                            </p>
                        </div>
                    </div>

                    {/* PENDIENTES */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex items-center gap-4">

                        <div className="bg-amber-100 text-amber-600 p-3 rounded-xl">
                            <Clock3 size={25} />
                        </div>

                        <div>
                            <p className="text-sm text-slate-500">
                            Pendientes
                            </p>

                            <p className="text-3xl font-bold text-slate-800">
                            {pendingRooms}
                            </p>
                        </div>
                    </div>

                </section>

                {/* PROGRESO */}
                <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-8">

                    <div className="flex items-center justify-between gap-4 mb-5">

                        <div>
                            <h2 className="text-lg font-bold text-slate-800">
                                Progreso general
                            </h2>

                            <p className="text-sm text-slate-500 mt-1">
                                Avance de los documentos del proceso
                            </p>
                        </div>

                        <span className="text-3xl font-bold text-blue-500">
                            {progress}%
                        </span>
                    </div>

                    <div className="w-full h-4 rounded-full bg-slate-200 overflow-hidden">
                        <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 transition-all duration-500"
                            style={{
                            width: `${progress}%`,
                            }}
                        />
                    </div>

                    <p className="text-sm text-slate-500 mt-4">
                        {completedRooms} de {totalRooms} documentos completados
                    </p>
                </section>

                {/* DOCUMENTOS */}
                <section>
                    <div className="flex items-center justify-between gap-4 mb-5">
                        <div>
                            <h2 className="text-xl font-bold text-slate-800">
                                Documentos del Flow
                            </h2>

                            <p className="text-sm text-slate-500 mt-1">
                                Accede a cada documento para completar sus campos.
                            </p>
                        </div>

                        <span className="hidden sm:inline-flex bg-blue-100 text-blue-600 rounded-full px-4 py-2 text-sm font-semibold">
                            {totalRooms} documento(s)
                        </span>

                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">

                        {data.flow.items.map(item => {

                            const totalFields = item.room.document.fields.length

                            const responses = item.room.responses.length

                            let roomStatus = 'Sin iniciar'

                            let statusClass =
                            'bg-red-100 text-red-600 border-none'

                            if (responses > 0) {
                            roomStatus = 'Pendiente'

                            statusClass =
                                'bg-amber-100 text-amber-700 border-none'
                            }

                            if (
                            totalFields > 0 &&
                            responses >= totalFields
                            ) {
                            roomStatus = 'Completada'

                            statusClass =
                                'bg-green-100 text-green-700 border-none'
                            }

                            if (item.room.isCompleted) {
                            roomStatus = 'Certificada'

                            statusClass =
                                'bg-blue-100 text-blue-700 border-none'
                            }

                            return (
                                <article
                                    key={item.room.id}
                                    className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition p-5 flex flex-col"
                                >
                                    <div className="flex items-start justify-between gap-3 mb-5">
                                        <div className="bg-blue-100 text-blue-600 p-3 rounded-xl">
                                            <FileText size={24} />
                                        </div>

                                        <span
                                            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusClass}`}
                                        >
                                            {roomStatus}
                                        </span>
                                    </div>

                                    <h3 className="text-base font-bold text-slate-800 break-words mb-2">
                                    {item.room.document.name}
                                    </h3>

                                    <p className="text-xs text-slate-400 mb-4">
                                    Sala: {item.room.link.slice(0, 12)}...
                                    </p>

                                    <div className="mt-auto">
                                        <div className="flex items-center justify-between text-xs text-slate-500 mb-4">

                                            <span>Campos diligenciados</span>

                                            <span className="font-semibold text-slate-500">
                                            {responses}/{totalFields}
                                            </span>
                                        </div>

                                        <Link
                                            href={`/room/${item.room.link}`}
                                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-100 hover:bg-blue-200 px-4 py-3 text-blue-600 text-sm font-semibold transition"
                                        >
                                            <ExternalLink size={17} />
                                            Abrir documento
                                        </Link>
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                </section>
            </main>    
        </div>
    )
}