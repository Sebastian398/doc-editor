import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'
import { canManageTrash, isTrashExpired } from '@/lib/trash'
import { emitDashboardUpdated, emitFlowUpdated } from '@/lib/socket-emitter'

export async function POST(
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

    if (!canManageTrash(role)) {
      return Response.json(
        {
          error:
            'No tienes permisos para restaurar documentos.',
        },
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

    const document = await prisma.document.findUnique({
      where: { id },

      select: {
        id: true,
        deletedAt: true,
        deletedById: true,
      },
    })

    if (!document) {
      return Response.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      )
    }

    if (document.deletedById !== session.user.id) {
      return Response.json(
        {
          error:
            'No puedes restaurar documentos de otra papelera.',
        },
        { status: 403 }
      )
    }

    if (!document.deletedAt) {
      return Response.json(
        {
          error:
            'Este documento no está en la papelera.',
        },
        { status: 409 }
      )
    }

    if (isTrashExpired(document.deletedAt)) {
      return Response.json(
        {
          error:
            'El periodo de recuperación ha vencido.',
        },
        { status: 410 }
      )
    }

    const result = await prisma.$transaction(async (tx) => {

      // RESTAURAR DOCUMENTO

      const restored = await tx.document.updateMany({
        where: {
          id,
          deletedAt: document.deletedAt,
          deletedById: session.user.id,
        },

        data: {
          deletedAt: null,
          deletedById: null,
        },
      })

      // EVITAR AUDITORÍA SI NO SE RESTAURÓ

      if (restored.count === 0) {
        return restored
      }

      // REGISTRAR RESTAURACIÓN HISTÓRICA

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          entity: 'DOCUMENT',
          entityId: id,
          action: 'RESTORED',
        },
      })

      return restored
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

    try {
      emitDashboardUpdated()
      emitFlowUpdated()
    } catch (error) {
      console.error(
        'No fue posible emitir actualización tras restaurar documento:',
        error
      )
    }

    return Response.json({
      success: true,
      message:
        'Documento restaurado correctamente.',
    })

  } catch (error) {
    console.error(
      'ERROR RESTAURANDO DOCUMENTO:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible restaurar el documento.',
      },
      { status: 500 }
    )
  }
}