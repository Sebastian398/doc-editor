import path from 'path'
import { prisma } from '@/lib/db'
import { unlink } from 'fs/promises'
import { authOptions } from '@/lib/auth'
import { canManageTrash } from '@/lib/trash'
import { getServerSession } from 'next-auth'
import { logSystemError } from '@/lib/error-logger'
import { emitDashboardUpdated, emitFlowUpdated } from '@/lib/socket-emitter'

export const runtime = 'nodejs'

// VALIDAR RUTA DEL PDF

const UUID_PDF =
  /^\/uploads\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf)$/i

function getSafePdfPath(fileUrl: string) {
  const match = UUID_PDF.exec(fileUrl)

  if (!match) {
    throw new Error(
      'La ruta del PDF no tiene un formato permitido.'
    )
  }

  return path.join(
    process.cwd(),
    'public',
    'uploads',
    match[1]
  )
}

// DELETE

export async function DELETE(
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

    if (!canManageTrash(session.user.role)) {
      return Response.json(
        { error: 'Acceso denegado' },
        { status: 403 }
      )
    }

    // VALIDAR ID

    const { id } = await params

    if (!id?.trim()) {
      return Response.json(
        { error: 'ID inválido' },
        { status: 400 }
      )
    }

    // VALIDAR CONFIRMACIÓN

    const body = await req.json().catch(() => null)

    if (body?.confirmation !== 'ELIMINAR') {
      return Response.json(
        { error: 'Confirmación inválida' },
        { status: 400 }
      )
    }

    // CONSULTAR DOCUMENTO

    const document = await prisma.document.findUnique({
      where: { id },

      select: {
        id: true,
        fileUrl: true,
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

    // VALIDAR PAPELERA

    if (!document.deletedAt) {
      return Response.json(
        {
          error:
            'El documento no está en la papelera.',
        },
        { status: 409 }
      )
    }

    if (document.deletedById !== session.user.id) {
      return Response.json(
        {
          error:
            'No puedes eliminar documentos de otra papelera.',
        },
        { status: 403 }
      )
    }

    // VALIDAR RUTA FÍSICA

    const pdfPath = getSafePdfPath(document.fileUrl)

    // ELIMINAR DE MYSQL

    const result = await prisma.$transaction(async tx => {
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

      await tx.pendingFileDeletion.upsert({
        where: {
          fileUrl: document.fileUrl,
        },
        create: {
          fileUrl: document.fileUrl,
        },
        update: {},
      })

      // REGISTRAR ELIMINACIÓN HISTÓRICA

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          entity: 'DOCUMENT',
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
            'El documento ya fue restaurado o modificado.',
        },
        { status: 409 }
      )
    }

    // ELIMINAR PDF FÍSICO

    let physicalDeletionCompleted = false

    try {
      await unlink(pdfPath)

      physicalDeletionCompleted = true

    } catch (error) {
      const fileError =
        error as NodeJS.ErrnoException

      if (fileError.code === 'ENOENT') {
        physicalDeletionCompleted = true
      } else {
        console.error(
          'ERROR ELIMINANDO PDF FÍSICO:',
          error
        )
        await logSystemError({
          module: 'TRASH',
          operation: 'DELETE_PHYSICAL_PDF',
          message: 'No fue posible eliminar el archivo PDF físico.',
          severity: 'ERROR',
        })
      }
    }

    // LIMPIAR REGISTRO PENDIENTE

    if (physicalDeletionCompleted) {
      try {
        await prisma.pendingFileDeletion.deleteMany({
          where: {
            fileUrl: document.fileUrl,
          },
        })
      } catch (error) {
        console.error(
          'ERROR LIMPIANDO REGISTRO PENDIENTE:',
          error
        )
        await logSystemError({
          module: 'TRASH',
          operation: 'CLEAN_PENDING_FILE',
          message: 'No fue posible limpiar el registro de eliminación pendiente.',
          severity: 'WARNING',
        })
      }
    }

    // NOTIFICAR CAMBIOS

    try {
      emitDashboardUpdated()
      emitFlowUpdated()
    } catch (error) {
      console.error(
        'ERROR NOTIFICANDO ELIMINACIÓN:',
        error
      )
    }

    // RESPUESTA

    return Response.json({
      success: true,
      physicalDeletionCompleted,
      message:
        physicalDeletionCompleted
          ? 'Documento y PDF eliminados definitivamente.'
          : 'Documento eliminado. PDF pendiente de limpieza.',
    })

  } catch (error) {
    console.error(
      'ERROR ELIMINANDO DOCUMENTO:',
      error
    )
    await logSystemError({
      module: 'TRASH',
      operation: 'DELETE_DOCUMENT',
      message: 'Error inesperado durante la eliminación definitiva de un documento.',
      severity: 'ERROR',
    })

    return Response.json(
      {
        error:
          'No fue posible eliminar definitivamente el documento.',
      },
      { status: 500 }
    )
  }
}