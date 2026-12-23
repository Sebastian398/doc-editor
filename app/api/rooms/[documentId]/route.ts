import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'

export async function GET(
  req: Request,
  {
    params,
  }: {
    params: Promise<{ documentId: string }>
  }
) {
  try {

    // VALIDAR SESIÓN
    const session =
      await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        {
          error: 'No autorizado',
        },
        {
          status: 401,
        }
      )
    }

    // VALIDAR ROL

    const role = session.user.role

    if (
      role !== 'ADMIN' &&
      role !== 'MANAGER'
    ) {
      return Response.json(
        {
          error: 'Acceso denegado',
        },
        {
          status: 403,
        }
      )
    }

    // OBTENER DOCUMENTO

    const { documentId } = await params

    if (!documentId?.trim()) {
      return Response.json(
        {
          error: 'documentId inválido',
        },
        {
          status: 400,
        }
      )
    }

    // VALIDAR PROPIETARIO

    const document =
      await prisma.document.findFirst({
        where: {
          id: documentId,
          deletedAt: null,
        },

        select: {
          ownerId: true,
        },
      })

    if (!document) {
      return Response.json(
        {
          error: 'Documento no encontrado',
        },
        {
          status: 404,
        }
      )
    }

    const isAdmin =
      role === 'ADMIN'

    const isOwner =
      document.ownerId === session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error:
            'No tienes permisos para consultar estas salas.',
        },
        {
          status: 403,
        }
      )
    }

    // CONSULTAR SALAS

    const roomsDb =
      await prisma.room.findMany({
        where: {
          documentId,
          deletedAt: null,
        },

        select: {
          id: true,
          link: true,
          isCompleted: true,

          responses: {
            select: {
              fieldId: true,
              value: true,
            },
          },

          document: {
            select: {
              fields: {
                select: {
                  id: true,
                },
              },
            },
          },
        },

        orderBy: {
          createdAt: 'desc',
        },
      })

    // CALCULAR PROGRESO POR CAMPOS

    const rooms = roomsDb.map(room => {

      const fieldIds = new Set(
        room.document.fields.map(
          field => field.id
        )
      )

      const totalFields =
        fieldIds.size

      const answeredFields =
        room.responses.filter(
          response =>
            fieldIds.has(response.fieldId) &&
            response.value.trim() !== ''
        ).length

      let status:
        | 'not_started'
        | 'pending'
        | 'completed'
        | 'certified'

      if (room.isCompleted) {

        status = 'certified'

      } else if (answeredFields === 0) {

        status = 'not_started'

      } else if (
        totalFields > 0 &&
        answeredFields >= totalFields
      ) {

        status = 'completed'

      } else {

        status = 'pending'

      }

      return {
        id: room.id,
        link: room.link,
        status,
        totalFields,
        answeredFields,
        isCompleted: room.isCompleted,
      }
    })

    // RESPUESTA
    return Response.json(
      rooms,
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    )

  } catch (error) {

    console.error(
      'ERROR CONSULTANDO SALAS:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible consultar las salas.',
      },
      {
        status: 500,
      }
    )
  }
}