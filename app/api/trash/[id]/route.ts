import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'
import { emitDashboardUpdated, emitRoomUpdated, emitFlowUpdated } from '@/lib/socket-emitter'

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    const role = session.user.role

    if (
      role !== 'ADMIN' &&
      role !== 'MANAGER'
    ) {
      return Response.json(
        { error: 'Acceso denegado' },
        { status: 403 }
      )
    }

    const { id } = await params

    if (!id?.trim()) {
      return Response.json(
        { error: 'ID inválido' },
        { status: 400 }
      )
    }

    const body = await req.json().catch(() => null)

    if (body?.confirmation !== 'ELIMINAR') {
      return Response.json(
        {
          error:
            'Debes confirmar la eliminación definitiva.',
        },
        { status: 400 }
      )
    }

    const room = await prisma.room.findUnique({
      where: { id },

      select: {
        id: true,
        link: true,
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

    if (!room.deletedAt) {
      return Response.json(
        {
          error:
            'La sala debe estar en la papelera.',
        },
        { status: 409 }
      )
    }

    if (room.deletedById !== session.user.id) {
      return Response.json(
        {
          error:
            'No puedes eliminar elementos de otra papelera.',
        },
        { status: 403 }
      )
    }

    if (room.document.deletedAt) {
      return Response.json(
        {
          error:
            'Esta sala pertenece a un documento eliminado. Administra su eliminación desde el documento.',
        },
        { status: 409 }
      )
    }

    const result = await prisma.$transaction(async (tx) => {

      // ELIMINAR SALA DEFINITIVAMENTE

      const deleted = await tx.room.deleteMany({
        where: {
          id,
          deletedAt: room.deletedAt,
          deletedById: session.user.id,

          document: {
            deletedAt: null,
          },
        },
      })

      // NO REGISTRAR AUDITORÍA SI NO SE ELIMINÓ

      if (deleted.count === 0) {
        return deleted
      }

      // REGISTRAR ELIMINACIÓN HISTÓRICA

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          entity: 'ROOM',
          entityId: id,
          action: 'DELETED',
        },
      })

      return deleted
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
        'Sala eliminada definitivamente.',
    })

  } catch (error) {
    console.error(
      'ERROR ELIMINANDO SALA DEFINITIVAMENTE:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible eliminar definitivamente la sala.',
      },
      { status: 500 }
    )
  }
}