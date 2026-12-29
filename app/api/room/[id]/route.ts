import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'

import {
  emitDashboardUpdated,
  emitRoomUpdated,
  emitFlowUpdated,
} from '@/lib/socket-emitter'


// GET SALA

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions)

  if (!session?.user) {
    return Response.json(
      { error: 'No autorizado' },
      { status: 401 }
    )
  }

  const { id } = await params

  const room = await prisma.room.findFirst({
    where: {
      link: id,
      deletedAt: null,
      document: {
        deletedAt: null,
      },
    },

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
    return Response.json(
      { error: 'Sala no encontrada' },
      { status: 404 }
    )
  }

  return Response.json(room)
}


// =====================================
// DELETE - MOVER A PAPELERA
// =====================================

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // =====================================
    // AUTENTICACIÓN
    // =====================================

    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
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
            'No tienes permisos para eliminar salas.',
        },
        { status: 403 }
      )
    }

    const { id } = await params

    // CONSULTAR SALA
    const room = await prisma.room.findUnique({
      where: {
        id,
      },

      include: {
        document: {
          select: {
            ownerId: true,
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

    // VALIDAR PROPIETARIO
    const isAdmin = role === 'ADMIN'

    const isOwner = room.document.ownerId === session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error:
            'No puedes eliminar una sala que pertenece a otro usuario.',
        },
        { status: 403 }
      )
    }

    // COMPROBAR SI YA ESTÁ ELIMINADA

    if (room.deletedAt) {
      return Response.json(
        {
          error:
            'Esta sala ya se encuentra en la papelera.',
        },
        { status: 409 }
      )
    }

    // ELIMINACIÓN LÓGICA + AUDITORÍA

    const result = await prisma.$transaction(async tx => {
      const updated = await tx.room.updateMany({
        where: {
          id,
          deletedAt: null,

          document: {
            deletedAt: null,

            ...(role !== 'ADMIN'
              ? { ownerId: session.user.id }
              : {}),
          },
        },

        data: {
          deletedAt: new Date(),
          deletedById: session.user.id,
        },
      })

      if (updated.count === 0) {
        return updated
      }

      await tx.auditLog.create({
        data: {
          userId: room.document.ownerId,
          action: 'TRASHED',
          entity: 'ROOM',
          entityId: room.id,
        },
      })

      return updated
    })

    if (result.count === 0) {
      return Response.json(
        {
          error:
            'La sala ya fue enviada a la papelera.',
        },
        { status: 409 }
      )
    }

    try {
      emitDashboardUpdated()
      emitRoomUpdated(id)
      emitFlowUpdated()
    } catch (error) {
      console.error(
        'ERROR NOTIFICANDO ELIMINACIÓN DE SALA:',
        error
      )
    }

    return Response.json({
      success: true,
      message:
        'Sala enviada correctamente a la papelera.',
    })

  } catch (error) {
    console.error(
      'ERROR MOVIENDO SALA A PAPELERA:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible mover la sala a la papelera.',
      },
      { status: 500 }
    )
  }
}