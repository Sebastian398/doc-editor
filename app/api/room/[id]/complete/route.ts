import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { lockRoom } from '@/lib/room-lock'
import { hashResponses } from '@/lib/crypto'
import { getServerSession } from 'next-auth'
import { generateSignerToken } from '@/lib/token'
import { logSystemError } from '@/lib/error-logger'
import {emitDashboardUpdated, emitRoomUpdated, emitFlowUpdated,} from '@/lib/socket-emitter'

export async function POST(
  req: Request,
  {
    params,
  }: {
    params: Promise<{ id: string }>
  }
) {
  try {
    const { id } = await params

    // VALIDAR SESIÓN

    const session =
      await getServerSession(authOptions)

    if (!session?.user) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    // EVIDENCIA TÉCNICA

    const userAgent =
      req.headers.get('user-agent')

    const forwardedFor =
      req.headers.get('x-forwarded-for')

    const realIp =
      forwardedFor
        ? forwardedFor.split(',')[0].trim()
        : req.headers.get('x-real-ip') ??
          'unknown'

    const signerToken =
      generateSignerToken()

    const signerName =
      session.user.name ?? null

    const signerEmail =
      session.user.email ?? null

    // TRANSACCIÓN

    const result = await prisma.$transaction(
      async (tx) => {
        // Bloquear sala

        const exists =
          await lockRoom(tx, id)

        if (!exists) {
          return {
            status: 404,
            error: 'Sala no encontrada',
          }
        }

        // Consultar sala y documento

        const room =
          await tx.room.findUnique({
            where: { id },

            include: {
              document: {
                include: {
                  fields: true,
                },
              },

              responses: true,
            },
          })

        if (!room) {
          return {
            status: 404,
            error: 'Sala no encontrada',
          }
        }

        // EVITAR DOBLE FINALIZACIÓN

        if (room.isCompleted) {
          return {
            status: 200,
            ok: true,
            alreadyCompleted: true,
          }
        }

        // VALIDAR CAMPOS

        const fields =
          room.document.fields

        if (fields.length === 0) {
          return {
            status: 400,
            error:
              'El documento no tiene campos configurados.',
          }
        }

        const missingFields =
          fields.filter(field => {
            const response =
              room.responses.find(
                item =>
                  item.fieldId === field.id
              )

            return (
              !response ||
              !response.value.trim()
            )
          })

        if (missingFields.length > 0) {
          return {
            status: 400,
            error:
              'Debes completar todos los campos antes de finalizar.',
          }
        }

        // VALIDAR HASH DOCUMENTAL

        if (!room.documentHash) {
          return {
            status: 400,
            error:
              'La sala no tiene un hash documental.',
          }
        }

        // CALCULAR HASH DEFINITIVO

        const canonicalResponses =
          room.responses.map(response => ({
            roomId: response.roomId,
            fieldId: response.fieldId,
            value: response.value,
          }))

        const responseHash =
          hashResponses(canonicalResponses)

        const signedAt = new Date()

        // FINALIZAR SALA

        await tx.room.update({
          where: { id },

          data: {
            isCompleted: true,
            signedAt,
            responseHash,
          },
        })

        // GENERAR CERTIFICADO

        await tx.completionCertificate.upsert({
          where: {
            roomId: id,
          },

          update: {
            signerToken,
            signerName,
            signerEmail,

            documentHash:
              room.documentHash,

            responseHash,

            ipAddress: realIp,
            userAgent,
            signedAt,
          },

          create: {
            roomId: id,

            signerToken,
            signerName,
            signerEmail,

            documentHash:
              room.documentHash,

            responseHash,

            ipAddress: realIp,
            userAgent,
            signedAt,
          },
        })

        // REGISTRAR FIRMA

        await tx.signatureRecord.create({
          data: {
            roomId: id,

            signerToken,
            signerName,
            signerEmail,

            ipAddress: realIp,
            userAgent,
            signedAt,
          },
        })

        // REGISTRAR FINALIZACIÓN HISTÓRICA

        await tx.auditLog.create({
          data: {
            userId: room.document.ownerId,
            action: 'COMPLETED',
            entity: 'ROOM',
            entityId: room.id,
            createdAt: signedAt,
          },
        })

        return {
          status: 200,
          ok: true,
          alreadyCompleted: false,
        }
      },
      {
        maxWait: 10000,
        timeout: 20000,
      }
    )

    // RESPONDER ERRORES

    if (!result.ok) {
      return Response.json(
        {
          error: result.error,
        },
        {
          status: result.status,
        }
      )
    }

    // NOTIFICAR CAMBIOS

    if (!result.alreadyCompleted) {
      emitDashboardUpdated()
      emitRoomUpdated(id)
      emitFlowUpdated()
    }

    return Response.json({
      ok: true,
      alreadyCompleted:
        result.alreadyCompleted,
    })

  } catch (error) {
    console.error(
      'ERROR FINALIZANDO SALA:',
      error
    )

    await logSystemError({
      module: 'ROOM',
      operation: 'COMPLETE_ROOM',
      message:
        'Error inesperado durante la finalización de una sala.',
      severity: 'CRITICAL',
    })

    return Response.json(
      {
        error:
          'No fue posible finalizar la sala.',
      },
      {
        status: 500,
      }
    )
  }
}