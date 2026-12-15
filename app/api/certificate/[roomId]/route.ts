import {
  verifyCertificateIntegrity,
} from '@/lib/verification'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  req: Request,
  {
    params,
  }: {
    params: Promise<{
      roomId: string
    }>
  }
) {
  try {
    // =====================================
    // 1. OBTENER ID DE SALA
    // =====================================

    const { roomId } = await params

    // =====================================
    // 2. VERIFICACIÓN CRIPTOGRÁFICA
    // =====================================

    const verification =
      await verifyCertificateIntegrity(roomId)

    if (!verification) {
      return Response.json(
        {
          error: 'Certificado no encontrado',
        },
        {
          status: 404,
        }
      )
    }

    // =====================================
    // 3. EXTRAER RESULTADOS
    // =====================================

    const {
      certificate,
      valid,
      documentHashMatch,
      responseHashMatch,
      roomCompleted,
    } = verification

    // =====================================
    // 4. RESPUESTA
    // =====================================

    return Response.json(
      {
        certificateId: certificate.id,

        roomId: certificate.roomId,

        documentName:
          certificate.room.document.name,

        documentHash:
          certificate.documentHash,

        responseHash:
          certificate.responseHash,

        signedAt:
          certificate.signedAt,

        ipAddress:
          certificate.ipAddress,

        userAgent:
          certificate.userAgent,

        signerName:
          certificate.signerName,

        signerEmail:
          certificate.signerEmail,

        valid,

        documentHashMatch,

        responseHashMatch,

        roomCompleted,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    )

  } catch (error) {
    console.error(
      'ERROR CONSULTANDO CERTIFICADO:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible verificar el certificado',
      },
      {
        status: 500,
      }
    )
  }
}