import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'


// =====================================
// GET - CONSULTAR PAPELERA
// =====================================

export async function GET() {
  try {

    // =====================================
    // VALIDAR SESIÓN
    // =====================================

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

    // =====================================
    // VALIDAR ROL
    // =====================================

    const role = session.user.role

    if (
      role !== 'ADMIN' &&
      role !== 'MANAGER'
    ) {
      return Response.json(
        {
          error:
            'No tienes permisos para consultar la papelera.',
        },
        {
          status: 403,
        }
      )
    }

    const isAdmin = role === 'ADMIN'
    const userId = session.user.id

    // =====================================
    // CONSULTAR DOCUMENTOS Y SALAS
    // =====================================

    const [documents, rooms] = await Promise.all([

      // DOCUMENTOS ELIMINADOS
      prisma.document.findMany({
        where: {
          deletedAt: {
            not: null,
          },

          ...(!isAdmin && {
            ownerId: userId,
          }),
        },

        select: {
          id: true,
          name: true,
          deletedAt: true,

          _count: {
            select: {
              rooms: true,
            },
          },
        },

        orderBy: {
          deletedAt: 'desc',
        },
      }),

      // SALAS ELIMINADAS INDIVIDUALMENTE
      prisma.room.findMany({
        where: {
          deletedAt: {
            not: null,
          },

          document: {
            deletedAt: null,

            ...(!isAdmin && {
              ownerId: userId,
            }),
          },
        },

        select: {
          id: true,
          link: true,
          deletedAt: true,
          isCompleted: true,

          document: {
            select: {
              name: true,
            },
          },
        },

        orderBy: {
          deletedAt: 'desc',
        },
      }),

    ])

    // =====================================
    // FORMATEAR DOCUMENTOS
    // =====================================

    const formattedDocuments = documents.map(doc => ({
      id: doc.id,
      name: doc.name,
      deletedAt: doc.deletedAt?.toISOString(),
      roomCount: doc._count.rooms,
    }))

    // =====================================
    // FORMATEAR SALAS
    // =====================================

    const formattedRooms = rooms.map(room => ({
      id: room.id,
      link: room.link,
      documentName: room.document.name,
      deletedAt: room.deletedAt?.toISOString(),
      isCompleted: room.isCompleted,
    }))

    // =====================================
    // RESPUESTA
    // =====================================

    return Response.json(
      {
        documents: formattedDocuments,
        rooms: formattedRooms,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    )

  } catch (error) {

    console.error(
      'ERROR CONSULTANDO PAPELERA:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible consultar la papelera.',
      },
      {
        status: 500,
      }
    )
  }
}
