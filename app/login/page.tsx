'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { signIn } from 'next-auth/react'
import { LogIn, Mail, LockKeyhole, UserPlus } from 'lucide-react'
import Swal from 'sweetalert2'

// VALIDAR REDIRECCIÓN
function getSafeRedirect(value: string | null) {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(value)
  ) {
    return null
  }

  return value
}

export default function LoginPage() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const redirect = getSafeRedirect(
    searchParams.get('redirect')
  )

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  // INICIAR SESIÓN
  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault()

    if (!email.trim() || !password.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'Campos incompletos',
        text: 'Debes ingresar correo y contraseña.',
        confirmButtonColor: '#2563eb',
      })

      return
    }

    setLoading(true)

    try {
      const result = await signIn('credentials', {
        email: email.trim(),
        password,
        redirect: false,
      })

      if (!result || result.error) {
        throw new Error(
          'Correo o contraseña incorrectos.'
        )
      }

      // Conservar destino original
      router.replace(redirect ?? '/')
      router.refresh()

    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Acceso denegado',
        text:
          error instanceof Error
            ? error.message
            : 'No fue posible iniciar sesión.',
        confirmButtonColor: '#2563eb',
      })

    } finally {
      setLoading(false)
    }
  }

  // IR A REGISTRO
  function goToRegister() {
    const url = redirect
      ? `/registro?redirect=${encodeURIComponent(redirect)}`
      : '/registro'

    router.push(url)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-slate-200 flex items-center justify-center p-4">

      <div className="w-full max-w-md">

        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">

          {/* ENCABEZADO */}
          <div className="bg-blue-600 px-8 py-7 text-center">

            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-white/20 flex items-center justify-center">
              <LogIn size={29} className="text-white" />
            </div>

            <h1 className="text-2xl font-bold text-white">
              Bienvenido a Doc Editor
            </h1>

            <p className="text-blue-100 text-sm mt-2">
              Ingresa para continuar con tus documentos
            </p>
          </div>

          {/* FORMULARIO */}
          <form
            onSubmit={handleSubmit}
            className="p-6 sm:p-8"
          >

            {redirect && (
              <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                Inicia sesión para acceder al enlace que te compartieron.
              </div>
            )}

            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Correo electrónico
            </label>

            <div className="relative mb-5">
              <Mail
                size={19}
                className="absolute left-3 top-3.5 text-slate-400"
              />

              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="correo@empresa.com"
                className="w-full rounded-xl border border-slate-300 bg-white pl-11 pr-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Contraseña
            </label>

            <div className="relative mb-3">
              <LockKeyhole
                size={19}
                className="absolute left-3 top-3.5 text-slate-400"
              />

              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Ingresa tu contraseña"
                className="w-full rounded-xl border border-slate-300 bg-white pl-11 pr-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            <div className="text-right mb-6">
              <button
                type="button"
                onClick={() => router.push('/f-password')}
                className="text-sm font-medium text-blue-600 hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-3 text-white font-semibold transition disabled:opacity-50"
            >
              <LogIn size={19} />
              {loading ? 'Ingresando...' : 'Iniciar sesión'}
            </button>

            <div className="mt-7 pt-6 border-t border-slate-100 text-center">

              <p className="text-sm text-slate-500 mb-3">
                ¿Todavía no tienes cuenta?
              </p>

              <button
                type="button"
                onClick={goToRegister}
                className="inline-flex items-center gap-2 text-blue-600 font-semibold text-sm hover:underline"
              >
                <UserPlus size={18} />
                Crear una cuenta
              </button>

            </div>

          </form>

        </div>

        <p className="text-center text-xs text-slate-500 mt-5">
          Doc Editor · Gestión documental y firmas electrónicas
        </p>

      </div>
    </div>
  )
}