import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'

import {
  emitDashboardUpdated,
  emitFlowUpdated,
} from '@/lib/socket-emitter'

// GET DOCUMENTO ACTIVO

export async function GET(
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

    const { id } = await params

    if (!id?.trim()) {
      return Response.json(
        { error: 'ID de documento inválido' },
        { status: 400 }
      )
    }

    const doc = await prisma.document.findFirst({
      where: {
        id,
        deletedAt: null,
      },

      include: {
        fields: true,
      },
    })

    if (!doc) {
      return Response.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      )
    }

    const isAdmin =
      session.user.role === 'ADMIN'

    const isOwner =
      doc.ownerId === session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error:
            'No tienes permisos para consultar este documento.',
        },
        { status: 403 }
      )
    }

    return Response.json(doc, {
      headers: {
        'Cache-Control': 'no-store',
      },
    })

  } catch (error) {
    console.error(
      'ERROR CONSULTANDO DOCUMENTO:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible consultar el documento.',
      },
      { status: 500 }
    )
  }
}

// =====================================
// DELETE - ENVIAR DOCUMENTO A PAPELERA
// =====================================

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
        {
          error:
            'No tienes permisos para eliminar documentos.',
        },
        { status: 403 }
      )
    }

    const { id } = await params

    if (!id?.trim()) {
      return Response.json(
        { error: 'ID de documento inválido' },
        { status: 400 }
      )
    }

    const document = await prisma.document.findUnique({
      where: { id },

      select: {
        id: true,
        ownerId: true,
        deletedAt: true,
      },
    })

    if (!document) {
      return Response.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      )
    }

    const isAdmin = role === 'ADMIN'

    const isOwner =
      document.ownerId === session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error:
            'No puedes eliminar documentos de otro usuario.',
        },
        { status: 403 }
      )
    }

    if (document.deletedAt) {
      return Response.json(
        {
          error:
            'Este documento ya se encuentra en la papelera.',
        },
        { status: 409 }
      )
    }

    // ELIMINACIÓN LÓGICA + AUDITORÍA

    const result = await prisma.$transaction(async tx => {
      const updated = await tx.document.updateMany({
        where: {
          id,
          deletedAt: null,

          ...(role !== 'ADMIN'
            ? { ownerId: session.user.id }
            : {}),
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
          userId: document.ownerId,
          action: 'TRASHED',
          entity: 'DOCUMENT',
          entityId: document.id,
        },
      })

      return updated
    })

    if (result.count === 0) {
      return Response.json(
        {
          error:
            'El documento ya fue enviado a la papelera.',
        },
        { status: 409 }
      )
    }

    try {
      emitDashboardUpdated()
      emitFlowUpdated()
    } catch (error) {
      console.error(
        'ERROR NOTIFICANDO ELIMINACIÓN DE DOCUMENTO:',
        error
      )
    }

    return Response.json({
      success: true,
      message:
        'Documento enviado correctamente a la papelera.',
    })

  } catch (error) {

    console.error(
      'ERROR MOVIENDO DOCUMENTO A PAPELERA:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible enviar el documento a la papelera.',
      },
      { status: 500 }
    )
  }
}