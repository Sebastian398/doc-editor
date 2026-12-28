import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'

import {
  emitDashboardUpdated,
  emitFlowUpdated,
} from '@/lib/socket-emitter'

import { canManageTrash } from '@/lib/trash'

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

    if (!canManageTrash(session.user.role)) {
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
        { error: 'Confirmación inválida' },
        { status: 400 }
      )
    }

    const document = await prisma.document.findUnique({
      where: { id },
      select: {
        id: true,
        fileUrl: true,
        deletedAt: true,
        deletedById: true,
        rooms: {
          select: {
            link: true,
          },
        },
      },
    })

    if (!document) {
      return Response.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      )
    }

    if (!document.deletedAt) {
      return Response.json(
        { error: 'El documento no está en la papelera' },
        { status: 409 }
      )
    }

    if (document.deletedById !== session.user.id) {
      return Response.json(
        { error: 'No puedes eliminar este documento' },
        { status: 403 }
      )
    }

    const result = await prisma.$transaction(async tx => {

    // 1. Comprobar que sigue en la papelera
    const deleted = await tx.document.deleteMany({
        where: {
        id,
        deletedAt: document.deletedAt,
        deletedById: session.user.id,
        },
    })

    if (deleted.count === 0) {
        return deleted
    }

    // 2. Registrar PDF pendiente de eliminación
    await tx.pendingFileDeletion.create({
        data: {
        fileUrl: document.fileUrl,
        },
    })

    // 3. Limpiar enlaces de Flows
    const roomLinks = document.rooms.map(
        room => room.link
    )

    if (roomLinks.length > 0) {
        await tx.flowRoom.deleteMany({
        where: {
            link: {
            in: roomLinks,
            },
        },
        })
    }

    return deleted
    })

    if (result.count === 0) {
    return Response.json(
        {
        error:
            'El documento ya fue restaurado o modificado.',
        },
        { status: 409 }
    )
    }

    // Notificaciones sin afectar la eliminación
    try {
    emitDashboardUpdated()
    emitFlowUpdated()
    } catch (error) {
    console.error(
        'ERROR NOTIFICANDO ELIMINACIÓN:',
        error
    )
    }

    return Response.json({
        success: true,
        message: 'Documento eliminado definitivamente. PDF pendiente de limpieza.',
    })

  } catch (error) {
    console.error('ERROR ELIMINANDO DOCUMENTO:', error)

    return Response.json(
      { error: 'No fue posible eliminar el documento.' },
      { status: 500 }
    )
  }
}