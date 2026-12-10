'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import Swal from 'sweetalert2'

export default function ForgotPasswordPage() {
    const router = useRouter()
    const [email, setEmail] = useState('')
    const [loading, setLoading] = useState(false)

    async function handleSubmit() {
        if (!email.trim()) {
        return
        }
        try { 
            setLoading(true)
            const res = await fetch(
                '/api/auth/f-password',
                {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json',},
                    body: JSON.stringify({email,}),
                }
            )
            const data = await res.json()
            if (!res.ok) {throw new Error()}
            const result =
            await Swal.fire({
                icon: 'success',
                title: 'Enlace generado',
                html: `
                <div style="word-break: break-all">
                    ${data.resetLink}
                </div>
                `,
                confirmButtonText:'Copiar y continuar',
                confirmButtonColor:'#3b82f6',
            })
                if (result.isConfirmed) {
                    await navigator.clipboard.writeText(
                        data.resetLink
                    )
                    window.location.href = data.resetLink
                }
            setEmail('')
        } catch {
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text:
                'No fue posible procesar la solicitud.',
                confirmButtonColor: '#3b82f6',
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-gray-100 flex items-center justify-center">
            <div className="bg-white p-8 rounded-xl shadow-lg w-full max-w-md">
                <div className="flex items-center gap-3 mb-4">
                    <button
                    type="button"
                    onClick={() => router.push('/login')}
                    className="
                    text-gray-600
                    hover:text-black
                    transition
                    "
                    >
                    <ArrowLeft size={31} />
                    </button>
                    <h1 className="text-2xl font-bold text-gray-800">
                    ¿Olvidaste tu contraseña?
                    </h1>
                </div>
                <p className="text-gray-500 mb-6">
                Ingresa tu correo y se generara un enlace para restablecer la contraseña.
                </p>
                <input
                    type="email"
                    value={email}
                    onChange={(e) =>
                        setEmail(e.target.value)
                    }
                    placeholder="correo@empresa.com"
                    className="
                    w-full
                    border
                    border-gray-300
                    rounded-lg
                    text-black
                    px-4
                    py-3
                    mb-4
                    "
                />
                <button
                disabled={loading}
                onClick={handleSubmit}
                className="
                w-full
                bg-blue-500
                text-white
                py-3
                rounded-lg
                hover:bg-blue-600
                "
                >
                    {
                    loading
                    ? 'Enviando...'
                    : 'Enviar enlace'
                    }
                </button>
            </div>
        </div>
    )
}
