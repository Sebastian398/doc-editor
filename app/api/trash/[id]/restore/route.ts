import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'

import {
  canManageTrash,
  isTrashExpired,
} from '@/lib/trash'

import {
  emitDashboardUpdated,
  emitRoomUpdated,
  emitFlowUpdated,
} from '@/lib/socket-emitter'

// =====================================
// POST - RESTAURAR SALA
// =====================================

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // =====================================
    // 1. VALIDAR SESIÓN
    // =====================================

    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    // =====================================
    // 2. VALIDAR ROL
    // =====================================

    if (!canManageTrash(session.user.role)) {
      return Response.json(
        {
          error:
            'No tienes permisos para restaurar salas.',
        },
        { status: 403 }
      )
    }

    // =====================================
    // 3. VALIDAR ID
    // =====================================

    const { id } = await params

    if (!id?.trim()) {
      return Response.json(
        { error: 'ID de sala inválido' },
        { status: 400 }
      )
    }

    // =====================================
    // 4. CONSULTAR SALA
    // =====================================

    const room = await prisma.room.findUnique({
      where: { id },

      select: {
        id: true,
        deletedAt: true,
        deletedById: true,

        document: {
          select: {
            deletedAt: true,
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

    // =====================================
    // 5. VALIDAR PAPELERA INDIVIDUAL
    // =====================================

    if (room.deletedById !== session.user.id) {
      return Response.json(
        {
          error:
            'No puedes restaurar salas de otra papelera.',
        },
        { status: 403 }
      )
    }

    // =====================================
    // 6. VALIDAR ESTADO
    // =====================================

    if (!room.deletedAt) {
      return Response.json(
        {
          error:
            'Esta sala no se encuentra en la papelera.',
        },
        { status: 409 }
      )
    }

    // =====================================
    // 7. VALIDAR DOCUMENTO
    // =====================================

    if (room.document.deletedAt) {
      return Response.json(
        {
          error:
            'No puedes restaurar esta sala porque su documento está eliminado. Primero restaura el documento.',
        },
        { status: 409 }
      )
    }

    // =====================================
    // 8. VALIDAR RETENCIÓN
    // =====================================

    if (isTrashExpired(room.deletedAt)) {
      return Response.json(
        {
          error:
            'El periodo de recuperación de esta sala ha vencido.',
        },
        { status: 410 }
      )
    }

    // =====================================
    // 9. RESTAURAR SALA
    // =====================================

    const result = await prisma.room.updateMany({
      where: {
        id,
        deletedAt: room.deletedAt,
        deletedById: session.user.id,

        document: {
          deletedAt: null,
        },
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

    // =====================================
    // 10. NOTIFICAR CAMBIOS
    // =====================================

    try {
      emitDashboardUpdated()
      emitRoomUpdated(id)
      emitFlowUpdated()

    } catch (error) {
      console.error(
        'ERROR NOTIFICANDO RESTAURACIÓN DE SALA:',
        error
      )
    }

    // =====================================
    // 11. RESPUESTA
    // =====================================

    return Response.json({
      success: true,
      message:
        'Sala restaurada correctamente.',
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