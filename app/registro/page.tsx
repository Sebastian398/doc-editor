'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { UserPlus, UserRound, Mail, LockKeyhole } from 'lucide-react'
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

export default function RegisterPage() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const redirect = getSafeRedirect(
    searchParams.get('redirect')
  )

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const loginUrl = redirect
    ? `/login?redirect=${encodeURIComponent(redirect)}`
    : '/login'

  // REGISTRAR USUARIO
  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault()

    const passwordRegex =
      /^(?=.*[A-Z])(?=.*[!@#$%^&*(),.?":{}|<>]).{6,}$/

    if (!passwordRegex.test(password)) {
      await Swal.fire({
        icon: 'warning',
        title: 'Contraseña inválida',
        text:
          'Debe tener mínimo 6 caracteres, una mayúscula y un carácter especial.',
        confirmButtonColor: '#2563eb',
      })

      return
    }

    if (password !== confirmPassword) {
      await Swal.fire({
        icon: 'warning',
        iconColor: '#f59e0b',
        title: 'Las contraseñas no coinciden',
        text:
          'Verifica que ambas contraseñas sean iguales.',
        confirmButtonColor: '#2563eb',
      })

      return
    }

    setLoading(true)

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(
          data.error ||
          'No fue posible crear la cuenta.'
        )
      }

      await Swal.fire({
        icon: 'success',
        title: 'Usuario creado',
        text: 'Tu cuenta fue creada correctamente.',
        timer: 1800,
        showConfirmButton: false,
      })

      router.replace(loginUrl)

    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Error al registrar usuario',
        text:
          error instanceof Error
            ? error.message
            : 'Ocurrió un error inesperado.',
        confirmButtonColor: '#2563eb',
      })

    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-slate-200 flex items-center justify-center p-4">

      <div className="w-full max-w-md">

        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">

          {/* ENCABEZADO */}
          <div className="bg-blue-600 px-6 py-7 relative">

            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-white/20 flex items-center justify-center">
              <UserPlus size={29} className="text-white" />
            </div>

            <h1 className="text-2xl font-bold text-white text-center">
              Crear cuenta
            </h1>

            <p className="text-blue-100 text-sm text-center mt-2">
              Regístrate para comenzar a utilizar Doc Editor
            </p>

          </div>

          {/* FORMULARIO */}
          <form
            onSubmit={handleSubmit}
            className="p-6 sm:p-8"
          >

            {redirect && (
              <div className="mb-5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                Después de registrarte podrás ingresar al enlace que te compartieron.
              </div>
            )}

            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Nombre completo
            </label>

            <div className="relative mb-4">
              <UserRound
                size={19}
                className="absolute left-3 top-3.5 text-slate-400"
              />

              <input
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Tu nombre completo"
                className="w-full rounded-xl border border-slate-300 pl-11 pr-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Correo electrónico
            </label>

            <div className="relative mb-4">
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
                className="w-full rounded-xl border border-slate-300 pl-11 pr-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Contraseña
            </label>

            <div className="relative mb-2">
              <LockKeyhole
                size={19}
                className="absolute left-3 top-3.5 text-slate-400"
              />

              <input
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Crea una contraseña segura"
                className="w-full rounded-xl border border-slate-300 pl-11 pr-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            <p className="text-xs text-slate-500 mb-5">
              Mínimo 6 caracteres, una mayúscula y un carácter especial.
            </p>

            <label
              htmlFor="confirmPassword"
              className="block text-sm font-semibold text-slate-700 mb-2"
            >
              Confirmar contraseña
            </label>

            <div className="relative mb-6">
              <LockKeyhole
                size={19}
                className="absolute left-3 top-3.5 text-slate-400"
              />

              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Escribe nuevamente tu contraseña"
                className="w-full rounded-xl border border-slate-300 pl-11 pr-4 py-3 text-slate-800 outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-3 text-white font-semibold transition disabled:opacity-50"
            >
              <UserPlus size={19} />
              {loading ? 'Creando cuenta...' : 'Crear cuenta'}
            </button>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center">
              <span className="text-sm text-slate-500">
                ¿Ya tienes una cuenta?
              </span>

              <button
                type="button"
                onClick={() => router.push(loginUrl)}
                className="ml-2 text-sm font-semibold text-blue-600 hover:underline"
              >
                Iniciar sesión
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