import { sha256 } from '@/lib/crypto'
import { prisma } from '@/lib/db'
import fs from 'fs/promises'
import path from 'path'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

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
    const { roomId } = await params

    // =====================================
    // 1. BUSCAR CERTIFICADO
    // =====================================

    const certificate =
      await prisma.completionCertificate.findUnique({
        where: {
          roomId,
        },

        include: {
          room: {
            include: {
              document: true,
            },
          },
        },
      })

    if (!certificate) {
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

    // =====================================
    // 2. LOCALIZAR DOCUMENTO ORIGINAL
    // =====================================

    const documentUrl =
      certificate.room.document.fileUrl

    const relativePath =
      documentUrl.replace(/^\/+/, '')

    const publicDirectory =
      path.resolve(process.cwd(), 'public')

    const filePath =
      path.resolve(publicDirectory, relativePath)

    // Evitar rutas fuera del directorio public
    if (
      !filePath.startsWith(
        publicDirectory + path.sep
      )
    ) {
      return Response.json(
        {
          valid: false,
          message: 'Ruta de documento inválida',
        },
        {
          status: 400,
        }
      )
    }

    // =====================================
    // 3. RECALCULAR HASH DOCUMENTO
    // =====================================

    let currentDocumentHash: string

    try {
      const pdfBuffer =
        await fs.readFile(filePath)

      currentDocumentHash =
        sha256(
          pdfBuffer.toString('base64')
        )
    } catch (error) {
      console.error(
        'ERROR LEYENDO PDF:',
        error
      )

      return Response.json(
        {
          valid: false,
          message:
            'No fue posible verificar el documento original',
        },
        {
          status: 500,
        }
      )
    }

    // =====================================
    // 4. CONSULTAR RESPUESTAS ACTUALES
    // =====================================

    const responses =
      await prisma.response.findMany({
        where: {
          roomId,
        },

        orderBy: {
          fieldId: 'asc',
        },
      })

    // =====================================
    // 5. RECALCULAR HASH RESPUESTAS
    // =====================================

    const currentResponseHash =
      sha256(
        JSON.stringify(responses)
      )

    // =====================================
    // 6. COMPARAR HASHES
    // =====================================

    const documentHashMatch =
      currentDocumentHash ===
      certificate.documentHash

    const responseHashMatch =
      currentResponseHash ===
      certificate.responseHash

    // =====================================
    // 7. VALIDAR ESTADO DE LA SALA
    // =====================================

    const roomCompleted =
      certificate.room.isCompleted

    // =====================================
    // 8. RESULTADO GENERAL
    // =====================================

    const valid =
      documentHashMatch &&
      responseHashMatch &&
      roomCompleted

    // =====================================
    // 9. CONSULTAR FIRMAS
    // =====================================

    const signatures =
    await prisma.signatureRecord.findMany({
      where: {roomId,},

      orderBy: {signedAt: 'asc',},

      select: {
        id: true,

        signerName: true,

        signerEmail: true,

        ipAddress: true,

        signedAt: true,
      },
    })

    // =====================================
    // 10. RESPUESTA FINAL
    // =====================================

    return Response.json({
      valid,

      certificateId: certificate.id,

      roomId: certificate.roomId,

      documentName: certificate.room.document.name,

      signedAt: certificate.signedAt,

      createdAt: certificate.createdAt,

      documentHash: certificate.documentHash,

      responseHash: certificate.responseHash,

      documentHashMatch,

      responseHashMatch,

      roomCompleted,

      signatures,
    }, {
      headers: {'Cache-Control': 'no-store',},
    })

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