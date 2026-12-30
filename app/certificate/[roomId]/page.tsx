'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { UAParser } from 'ua-parser-js'
import QRCode from 'react-qr-code'

type CertificateType = {
  certificateId: string
  roomId: string
  documentName: string
  documentHash: string
  responseHash: string
  signedAt: string
  ipAddress: string
  userAgent: string
  signerName?: string
  signerEmail?: string
  valid: boolean
  documentHashMatch: boolean
  responseHashMatch: boolean
  roomCompleted: boolean
  roomLink: string

}

export default function CertificatePage({
  params,
}: {
  params: Promise<{
    roomId: string
  }>
}) {

  const [certificate, setCertificate] = useState<CertificateType | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    async function load() {
      try {

        const resolved = await params
        const res = await fetch(`/api/certificate/${resolved.roomId}`)
        if (!res.ok) {
          throw new Error()
        }
        const data = await res.json()
        setCertificate(data)
      } catch {
        setCertificate(null)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 flex-col">
        <p className="text-gray-600 mb-3 font-medium">
          Cargando certificado...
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
  if (!certificate) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div
          className="
            bg-white
            rounded-2xl
            shadow-sm
            border
            p-12
            text-center
            max-w-lg
          "
        >
          <div className="text-6xl mb-4">
            ❌
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">
            Certificado no encontrado
          </h2>
          <p className="text-gray-500">
            No fue posible localizar el certificado solicitado.
          </p>
        </div>
      </div>
    )
  }

  const parser = new UAParser(certificate.userAgent ?? '')
  const browser = parser.getBrowser()
  const device = parser.getDevice()
  const os = parser.getOS()

  return (
    <div className="min-h-screen bg-gray-100 p-8 text-gray-800">
      <div className="max-w-4xl mx-auto bg-white rounded-xl shadow p-8">
        <div className="flex items-center gap-4 mb-8">

          <button
            type="button"
            onClick={() => router.push(`/room/${certificate.roomLink}`)}
            aria-label="Volver a la sala"
            className="shrink-0 inline-flex items-center justify-center rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition"
          >
            <ArrowLeft size={31} />
          </button>

          <h1 className="flex-1 text-2xl sm:text-3xl font-bold text-gray-800">
            Certificado de verificación de documento digital
          </h1>

        </div>

        <div className="flex gap-4 mb-8">
          <a
            href={`/api/certificate-pdf/${certificate.roomId}`} 
            className="
            bg-blue-200 
            hover:bg-blue-300 
            text-blue-600 
            font-medium 
            px-4  
            py-3 
            rounded-lg 
            transition">
            Descargar
          </a>
          <a
            href={`/verify/${certificate.roomId}`}
            className="
              bg-green-200
              hover:bg-green-300
              text-green-700
              font-medium
              px-4
              py-3
              rounded-lg
            "
          >
            Verificar
          </a>
        </div>
        <div className="space-y-6">
          <div>
            <h2 className="font-bold">
              Documento
            </h2>
            <p>
              {certificate.documentName}
            </p>
          </div>

          {certificate.signerName && (

            <div>
              <h2 className="font-bold">
                Firmante
              </h2>
              <p>
                {certificate.signerName}
              </p>
            </div>
          )}

          {certificate.signerEmail && (

            <div>
              <h2 className="font-bold">
                Correo
              </h2>
              <p>
                {certificate.signerEmail}
              </p>
            </div>
          )}
          <div>
            <h2 className="font-bold">
              ID de certificado
            </h2>
            <p>
              {certificate.certificateId}
            </p>
          </div>
          <div>
            <h2 className="font-bold">
              ID de sala
            </h2>
            <p>
              {certificate.roomId}
            </p>
          </div>
          <div>
            <h2 className="font-bold">
              Firmado
            </h2>
            <p>
              {
                new Date(certificate.signedAt).toLocaleString()
              }
            </p>
          </div>
          <div>
            <h2 className="font-bold">
              Dirección IP
            </h2>
            <p>
              {certificate.ipAddress}
            </p>
          </div>
          <div>
            <h2 className="font-bold">
              Estado
            </h2>
            {
              certificate.valid
              ? (
                <span className="
                bg-green-200
                text-green-700
                px-3
                py-1
                rounded-full
                ">
                  Válido
                </span>
              ): (
                <span className="
                bg-red-200
                text-red-700
                px-3
                py-1
                rounded-full
                ">
                  Invalido
                </span>
              )
            }
          </div>

          {/* RESULTADOS DE VERIFICACIÓN */}
            <div className="border rounded-xl p-5 bg-gray-50">

              <h2 className="font-bold text-lg mb-4">
                Verificación de integridad
              </h2>

              <div className="space-y-3 text-sm">

                <div className="flex justify-between gap-4">
                  <span>Integridad del documento</span>

                  <span className={
                    certificate.documentHashMatch
                      ? 'text-green-600 font-semibold'
                      : 'text-red-600 font-semibold'
                  }>
                    {certificate.documentHashMatch
                      ? 'Correcta'
                      : 'No confirmada'}
                  </span>
                </div>

                <div className="flex justify-between gap-4">
                  <span>Integridad de respuestas</span>

                  <span className={
                    certificate.responseHashMatch
                      ? 'text-green-600 font-semibold'
                      : 'text-red-600 font-semibold'
                  }>
                    {certificate.responseHashMatch
                      ? 'Correcta'
                      : 'No confirmada'}
                  </span>
                </div>

                <div className="flex justify-between gap-4">
                  <span>Estado de sala</span>

                  <span className={
                    certificate.roomCompleted
                      ? 'text-green-600 font-semibold'
                      : 'text-red-600 font-semibold'
                  }>
                    {certificate.roomCompleted
                      ? 'Finalizada'
                      : 'No finalizada'}
                  </span>
                </div>

              </div>
            </div>

          <div>
            <h2 className="font-bold mb-2">
              Hash del documento
            </h2>
            <code className="
              break-all
              text-sm
              bg-gray-100
              p-2
              block
              rounded
              overflow-x-auto
            ">
              {certificate.documentHash}
            </code>
            <button
            onClick={() =>
              navigator.clipboard.writeText(
              certificate.documentHash
              )
            }
            className="
            text-sm
            text-blue-600
            hover:underline
            mt-2
            "
            >
            Copiar hash
            </button>
          </div>
          <div>
            <h2 className="font-bold mb-2">
              Hash de respuesta
            </h2>
            <code className="
              break-all
              text-sm
              bg-gray-100
              p-2
              block
              rounded
            ">
              {certificate.responseHash}
            </code>
            <button
            onClick={() =>
              navigator.clipboard.writeText(
              certificate.responseHash
              )
            }
            className="
            text-sm
            text-blue-600
            hover:underline
            mt-2
            "
            >
            Copiar hash
            </button>
          </div>
          <div>
            <h2 className="font-bold mb-2">
              Información del dispositivo
            </h2>
            <div
              className="
                inline-flex
                px-3
                py-2
                rounded-lg
                text-sm
                font-medium
              "
            >
              Navegador: {browser.name} {' '} {browser.version}
            </div>
            <div>
              <div className="
                inline-flex
                px-3
                py-2
                rounded-lg
                text-sm
                font-medium
              ">
              Sistema: {os.name} {' '} {os.version}
              </div>
            </div>
            <div>
              <div className="
                inline-flex
                px-3
                py-2
                rounded-lg
                text-sm
                font-medium
              ">
              Dispositivo: {device.type || 'Desktop'}
              </div>
            </div>
            <div className="my-8">
              <h2 className="font-semibold mb-3">
                QR de Validación
              </h2>
              <div className="bg-white p-4 inline-block border rounded">
                <QRCode
                  value={`${window.location.origin}/verify/${certificate.roomId}`}
                  size={180}
                />
              </div>
            </div>
          </div>
        </div>
      
        {/* AVISO LEGAL */}
        <section className="mt-10 border-t border-gray-200 pt-6">

          <h2 className="text-lg font-bold text-gray-800 mb-4">
            Aviso legal
          </h2>

          <div className="text-sm text-gray-600 leading-relaxed space-y-3">

            <p>
              Este certificado registra la finalización del
              documento dentro de Doc-Editor.
            </p>

            <p>
              La integridad del documento y sus respuestas
              se comprueba mediante comparaciones
              criptográficas SHA-256.
            </p>

            <p>
              Si los datos actuales no coinciden con los
              hashes registrados, la verificación de
              integridad fallará.
            </p>

            <p>
              Este certificado no sustituye por sí solo
              una firma digital certificada.
            </p>

          </div>

        </section>

        {/* PIE DE PÁGINA */}
        <footer className="mt-8 border-t border-gray-200 pt-5">

          <p className="text-xs text-gray-500 text-center">
            Certificado generado automáticamente por Doc-Editor.
          </p>

          <p className="text-xs text-gray-500 text-center mt-2">
            Verifique su integridad mediante el código QR
            o el enlace de validación incluido.
          </p>

        </footer>
      </div>
    </div>
  )
}