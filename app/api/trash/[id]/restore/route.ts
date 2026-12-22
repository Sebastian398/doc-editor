import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'
import { emitDashboardUpdated, emitRoomUpdated, emitFlowUpdated,} from '@/lib/socket-emitter'

const RETENTION_DAYS = 30

// POST - RESTAURAR SALA
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {

    // VALIDAR SESIÓN
    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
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
            'No tienes permisos para restaurar salas.',
        },
        { status: 403 }
      )
    }

    const { id } = await params

    if (!id?.trim()) {
      return Response.json(
        { error: 'ID de sala inválido' },
        { status: 400 }
      )
    }

    // CONSULTAR SALA
    const room = await prisma.room.findUnique({
      where: { id },

      include: {
        document: {
          select: {
            ownerId: true,
          },
        },
      },
    })

    if (!room) {
      return Response.json(
        { error: 'Sala no encontrada' },
        { status: 404 }
      )
    }

    // VALIDAR PROPIETARIO
    const isAdmin = role === 'ADMIN'

    const isOwner =
      room.document.ownerId === session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error:
            'No tienes permisos para restaurar esta sala.',
        },
        { status: 403 }
      )
    }

    // VALIDAR ESTADO
    if (!room.deletedAt) {
      return Response.json(
        {
          error:
            'Esta sala no se encuentra en la papelera.',
        },
        { status: 409 }
      )
    }

    // VALIDAR RETENCIÓN
    const expiration =
      room.deletedAt.getTime() +
      RETENTION_DAYS * 24 * 60 * 60 * 1000

    if (Date.now() >= expiration) {
      return Response.json(
        {
          error:
            'El periodo de recuperación de esta sala ha vencido.',
        },
        { status: 410 }
      )
    }

    // RESTAURAR SALA
    const result = await prisma.room.updateMany({
      where: {
        id,
        deletedAt: room.deletedAt,
      },

      data: {
        deletedAt: null,
        deletedById: null,
      },
    })

    if (result.count === 0) {
      return Response.json(
        {
          error:
            'La sala ya fue restaurada o modificada.',
        },
        { status: 409 }
      )
    }

    // NOTIFICAR CAMBIOS
    emitDashboardUpdated()
    emitRoomUpdated(id)
    emitFlowUpdated()

    return Response.json({
      success: true,
      message: 'Sala restaurada correctamente.',
    })

  } catch (error) {
    console.error(
      'ERROR RESTAURANDO SALA:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible restaurar la sala.',
      },
      { status: 500 }
    )
  }
}