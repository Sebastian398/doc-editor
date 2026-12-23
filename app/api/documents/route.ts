import { prisma } from '@/lib/db'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

export async function GET() {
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

    // CONSULTAR DOCUMENTOS

    const docs =
      await prisma.document.findMany({
        where: {
          ownerId: session.user.id,
          deletedAt: null,
        },

        include: {
          fields: {
            select: {
              id: true,
            },
          },

          rooms: {
            where: {
              deletedAt: null,
            },

            select: {
              id: true,
              isCompleted: true,

              responses: {
                select: {
                  fieldId: true,
                  value: true,
                },
              },
            },
          },
        },

        orderBy: {
          createdAt: 'desc',
        },
      })

    // CALCULAR PROGRESO

    const documentsWithProgress =
      docs.map(doc => {

        const fieldIds = new Set(
          doc.fields.map(field => field.id)
        )

        const totalFields =
          fieldIds.size

        const totalRooms =
          doc.rooms.length

        const completedRooms =
          doc.rooms.filter(room => {

            if (room.isCompleted) {
              return true
            }

            if (totalFields === 0) {
              return false
            }

            const answeredFields =
              room.responses.filter(
                response =>
                  fieldIds.has(response.fieldId) &&
                  response.value.trim() !== ''
              ).length

            return (
              answeredFields >= totalFields
            )
          }).length

        return {
          id: doc.id,
          name: doc.name,
          fileUrl: doc.fileUrl,
          ownerId: doc.ownerId,
          createdAt: doc.createdAt,

          totalRooms,
          completedRooms,
        }
      })

    // RESPONDER

    return Response.json(
      documentsWithProgress,
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    )
  } catch (error) {
    console.error(
      'ERROR CONSULTANDO DOCUMENTOS:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible consultar los documentos.',
      },
      {
        status: 500,
      }
    )
  }
}