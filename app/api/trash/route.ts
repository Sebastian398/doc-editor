import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'


// GET - CONSULTAR PAPELERA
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

    // VALIDAR ROL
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

    // =====================================
    // CONSULTAR SALAS ELIMINADAS
    // =====================================

    const isAdmin = role === 'ADMIN'

    const rooms = await prisma.room.findMany({
      where: {
        deletedAt: {
          not: null,
        },

        ...(!isAdmin && {
          document: {
            ownerId: session.user.id,
          },
        }),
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
    })

    // =====================================
    // FORMATEAR RESPUESTA
    // =====================================

    const result = rooms.map(room => ({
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
      result,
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