import { prisma } from '@/lib/db'
import { sha256 } from '@/lib/crypto'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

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

    const session =
      await getServerSession(
        authOptions
      )

    if (!session?.user) {

      return Response.json(
        {
          error: 'No autorizado',
        },
        {
          status: 401,
        }
      )

    }

    const body: {
      responses: ResponseInput[]
    } = await req.json()

    if (
      !body.responses ||
      body.responses.length === 0
    ) {

      return Response.json(
        {
          error:
            'No se recibieron respuestas',
        },
        {
          status: 400,
        }
      )

    }

    const roomId = body.responses[0]?.roomId

    if (!roomId) {

      return Response.json(
        {
          error:
            'roomId inválido',
        },
        {
          status: 400,
        }
      )

    }

    const invalidRoom =
      body.responses.some(
        response =>
          response.roomId !== roomId
      )
    const room = await prisma.room.findUnique({
      where: {
        id: roomId,
      },

      select: {
        isCompleted: true,
      },
    })

    if (!room) {
      return Response.json(
        {
          error: 'Sala no encontrada',
        },
        {
          status: 404,
        }
      )
    }

    if (room.isCompleted) {
      return Response.json(
        {
          error:
            'Este documento ya fue finalizado y no permite modificaciones.',
        },
        {
          status: 403,
        }
      )
    }

    if (invalidRoom) {

      return Response.json(
        {
          error:
            'Las respuestas pertenecen a salas diferentes',
        },
        {
          status: 400,
        }
      )

    }

    for (const response of body.responses) {

      await prisma.response.upsert({

        where: {
          roomId_fieldId: {
            roomId: response.roomId,
            fieldId: response.fieldId,
          },
        },

        update: {
          value: response.value,
        },

        create: {
          roomId: response.roomId,
          fieldId: response.fieldId,
          value: response.value,
        },

      })

    }

    const allResponses =
      await prisma.response.findMany({

        where: {roomId,},

        orderBy: {fieldId: 'asc',},

      })

    const responseHash =
      sha256(
        JSON.stringify(allResponses)
      )

    await prisma.room.update({
      where: {id: roomId,},
      data: {responseHash,},
    })

    emitDashboardUpdated()
    emitRoomUpdated(roomId)
    emitFlowUpdated()

    return Response.json({
      ok: true,
    })

  } catch (error) {

    console.error(error)

    return Response.json(
      {error: 'No fue posible guardar las respuestas',},
      {status: 500,}
    )

  }

}