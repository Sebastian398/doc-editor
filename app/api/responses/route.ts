import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { lockRoom } from '@/lib/room-lock'
import { getServerSession } from 'next-auth'
import { hashResponses } from '@/lib/crypto'
import { logSystemError } from '@/lib/error-logger'

import {
  emitDashboardUpdated,
  emitRoomUpdated,
  emitFlowUpdated,
} from '@/lib/socket-emitter'

type ResponseInput = {
  value: string
  fieldId: string
  roomId: string
}

export async function POST(req: Request) {
  try {
    // VALIDAR SESIÓN

    const session =
      await getServerSession(authOptions)

    if (!session?.user) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    // VALIDAR DATOS

    const body: {
      responses: ResponseInput[]
    } = await req.json()

    if (
      !Array.isArray(body.responses) ||
      body.responses.length === 0
    ) {
      return Response.json(
        { error: 'No se recibieron respuestas' },
        { status: 400 }
      )
    }

    const roomId = body.responses[0]?.roomId

    if (!roomId) {
      return Response.json(
        { error: 'roomId inválido' },
        { status: 400 }
      )
    }

    const invalidResponse =
      body.responses.some(
        response =>
          response.roomId !== roomId ||
          typeof response.fieldId !== 'string' ||
          !response.fieldId ||
          typeof response.value !== 'string'
      )

    if (invalidResponse) {
      return Response.json(
        {
          error:
            'Las respuestas recibidas son inválidas.',
        },
        { status: 400 }
      )
    }

    // TRANSACCIÓN

    const result = await prisma.$transaction(
      async (tx) => {
        // Bloquear sala

        const exists =
          await lockRoom(tx, roomId)

        if (!exists) {
          return {
            status: 404,
            error: 'Sala no encontrada',
          }
        }

        // Consultar estado actualizado

        const room = await tx.room.findUnique({
          where: { id: roomId },

          select: {
            isCompleted: true,
            documentId: true,
          },
        })

        if (!room) {
          return {
            status: 404,
            error: 'Sala no encontrada',
          }
        }

        if (room.isCompleted) {
          return {
            status: 403,
            error:
              'Este documento ya fue finalizado y no permite modificaciones.',
          }
        }

        // Comprobar que los campos pertenecen al documento de la sala

        const validFields =
          await tx.field.findMany({
            where: {
              documentId: room.documentId,
            },
            select: {
              id: true,
            },
          })

        const validIds = new Set(
          validFields.map(field => field.id)
        )

        const allFieldsValid =
          body.responses.every(
            response =>
              validIds.has(response.fieldId)
          )

        if (!allFieldsValid) {
          return {
            status: 400,
            error:
              'Una o más respuestas no pertenecen al documento.',
          }
        }

        // GUARDAR RESPUESTAS

        for (const response of body.responses) {
          await tx.response.upsert({
            where: {
              roomId_fieldId: {
                roomId,
                fieldId: response.fieldId,
              },
            },

            update: {
              value: response.value,
            },

            create: {
              roomId,
              fieldId: response.fieldId,
              value: response.value,
            },
          })
        }

        // CALCULAR HASH CANÓNICO

        const allResponses =
          await tx.response.findMany({
            where: { roomId },

            select: {
              roomId: true,
              fieldId: true,
              value: true,
            },
          })

        const responseHash =
          hashResponses(allResponses)

        // ACTUALIZAR SALA

        await tx.room.update({
          where: { id: roomId },

          data: {
            responseHash,
          },
        })

        return {
          status: 200,
          ok: true,
        }
      },
      {
        maxWait: 10000,
        timeout: 20000,
      }
    )

    // RESPUESTA
    if (!result.ok) {
      return Response.json(
        { error: result.error },
        { status: result.status }
      )
    }

    // Emitir eventos después de confirmar la transacción

    emitDashboardUpdated()
    emitRoomUpdated(roomId)
    emitFlowUpdated()

    return Response.json({
      ok: true,
    })

  } catch (error) {
    console.error(
      'ERROR GUARDANDO RESPUESTAS:',
      error
    )

    await logSystemError({
      module: 'RESPONSES',
      operation: 'SAVE_RESPONSES',
      message:
        'Error inesperado durante el guardado de respuestas.',
      severity: 'ERROR',
    })

    return Response.json(
      {
        error:
          'No fue posible guardar las respuestas',
      },
      { status: 500 }
    )
  }
}