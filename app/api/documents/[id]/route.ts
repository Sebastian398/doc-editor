import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'

import {
  emitDashboardUpdated,
  emitFlowUpdated,
} from '@/lib/socket-emitter'


// =====================================
// GET DOCUMENTO
// =====================================

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const doc = await prisma.document.findUnique({
      where: { id },
      include: { fields: true },
    })

    if (!doc) {
      return Response.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      )
    }

    return Response.json(doc)

  } catch (error) {
    console.error('GET DOCUMENT ERROR:', error)

    return Response.json(
      { error: 'Error consultando documento' },
      { status: 500 }
    )
  }
}


// =====================================
// DELETE DOCUMENTO
// =====================================

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {

    // =====================================
    // VALIDAR SESIÓN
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

    // =====================================
    // CONSULTAR DOCUMENTO
    // =====================================

    const document = await prisma.document.findUnique({
      where: { id },

      select: {
        id: true,
        ownerId: true,

        _count: {
          select: {
            rooms: true,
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

    // =====================================
    // VALIDAR PROPIETARIO
    // =====================================

    const isAdmin = role === 'ADMIN'

    const isOwner =
      document.ownerId === session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error:
            'No puedes eliminar un documento que pertenece a otro usuario.',
        },
        { status: 403 }
      )
    }

    // =====================================
    // PROTEGER SALAS Y CERTIFICADOS
    // =====================================

    if (document._count.rooms > 0) {
      return Response.json(
        {
          error:
            'Este documento tiene salas asociadas. Debes conservarlo para proteger sus respuestas, firmas y certificados.',
        },
        { status: 409 }
      )
    }

    // =====================================
    // ELIMINAR DOCUMENTO SIN SALAS
    // =====================================

    await prisma.$transaction(async (tx) => {

      await tx.field.deleteMany({
        where: {
          documentId: id,
        },
      })

      await tx.document.delete({
        where: {
          id,
        },
      })

    })

    // =====================================
    // NOTIFICAR CAMBIOS
    // =====================================

    emitDashboardUpdated()
    emitFlowUpdated()

    return Response.json({
      success: true,
      message: 'Documento eliminado correctamente.',
    })

  } catch (error) {
    console.error('DELETE DOCUMENT ERROR:', error)

    return Response.json(
      {
        error:
          'No fue posible eliminar el documento.',
      },
      { status: 500 }
    )
  }
}