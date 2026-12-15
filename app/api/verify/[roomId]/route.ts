import { prisma } from '@/lib/db'
import {verifyCertificateIntegrity,} from '@/lib/verification'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(
  req: Request,
  {
    params,
  }: {
    params: Promise<{ roomId: string }>
  }
) {
  try {
    const { roomId } = await params

    const verification =
      await verifyCertificateIntegrity(roomId)

    if (!verification) {
      return Response.json(
        {
          valid: false,
          message: 'Certificado no encontrado',
        },
        {
          status: 404,
        }
      )
    }

    const {
      certificate,
      valid,
      documentHashMatch,
      responseHashMatch,
      roomCompleted,
    } = verification

    const signatures =
      await prisma.signatureRecord.findMany({
        where: {
          roomId,
        },

        orderBy: {
          signedAt: 'asc',
        },

        select: {
          id: true,
          signerName: true,
          signerEmail: true,
          ipAddress: true,
          signedAt: true,
        },
      })

    return Response.json(
      {
        valid,

        certificateId:
          certificate.id,

        roomId:
          certificate.roomId,

        documentName:
          certificate.room.document.name,

        signedAt:
          certificate.signedAt,

        createdAt:
          certificate.createdAt,

        documentHash:
          certificate.documentHash,

        responseHash:
          certificate.responseHash,

        documentHashMatch,
        responseHashMatch,
        roomCompleted,

        signatures,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    )

  } catch (error) {
    console.error(
      'ERROR VERIFICANDO CERTIFICADO:',
      error
    )

    return Response.json(
      {
        valid: false,
        message:
          'No fue posible verificar el certificado',
      },
      {
        status: 500,
      }
    )
  }
}