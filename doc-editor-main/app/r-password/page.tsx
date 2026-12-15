'use client'

import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import Swal from 'sweetalert2'

export default function ResetPasswordPage() {

 const params =
  useSearchParams()

 const token =
  params.get('token')

 const [
  password,
  setPassword,
 ] = useState('')

 const [
  confirmPassword,
  setConfirmPassword,
 ] = useState('')

 const [
  loading,
  setLoading,
 ] = useState(false)

 async function handleSubmit() {

  if (
   password !==
   confirmPassword
  ) {

   return Swal.fire({
    icon: 'warning',
    title:
     'Las contraseñas no coinciden',
   })

  }

  try {

   setLoading(true)

   const res =
    await fetch(
     '/api/auth/r-password',
     {
      method: 'POST',
      headers: {
       'Content-Type':
        'application/json',
      },
      body: JSON.stringify({
       token,
       password,
      }),
     }
    )

   if (!res.ok) {
    throw new Error()
   }

   await Swal.fire({
    icon: 'success',
    title: 'Contraseña actualizada',
   })

   window.location.href = '/login'

  } catch {

   await Swal.fire({
    icon: 'error',
    title:
     'Enlace inválido o expirado',
   })

  } finally {

   setLoading(false)

  }

 }

 return (

  <div className="min-h-screen bg-gray-100 flex items-center justify-center">

   <div className="bg-white p-8 rounded-xl shadow-lg w-full max-w-md">

    <h1 className="text-2xl font-bold mb-6 text-black">

     Restablecer contraseña

    </h1>

    <input
     type="password"
     placeholder="Nueva contraseña"
     value={password}
     onChange={(e) =>
      setPassword(
       e.target.value
      )
     }
     className="w-full border rounded-lg px-4 py-3 mb-4 text-gray-700"
    />

    <input
     type="password"
     placeholder="Confirmar contraseña"
     value={confirmPassword}
     onChange={(e) =>
      setConfirmPassword(
       e.target.value
      )
     }
     className="w-full border rounded-lg px-4 py-3 mb-6 text-gray-700"
    />

    <button
     disabled={loading}
     onClick={handleSubmit}
     className="
      w-full
      bg-green-200
      text-green-600
      hover:bg-green-300
      py-3
      rounded-lg
     "
    >
     {
      loading
      ? 'Actualizando...'
      : 'Actualizar contraseña'
     }
    </button>

   </div>

  </div>

 )
}