import path from 'path'
import { unlink } from 'fs/promises'

import { prisma } from '@/lib/db'
import { getTrashExpirationDate } from '@/lib/trash'
import { logSystemError } from '@/lib/error-logger'

export const runtime = 'nodejs'

const UUID_PDF =
  /^\/uploads\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf)$/i

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET

  if (
    !secret ||
    req.headers.get('authorization') !== `Bearer ${secret}`
  ) {
    return Response.json(
      { error: 'No autorizado' },
      { status: 401 }
    )
  }

  try {

    const expirationDate = getTrashExpirationDate()

    const results = {
      roomsDeleted: 0,
      documentsDeleted: 0,
      filesDeleted: 0,
      errors: 0,
    }

    // ELIMINAR SALAS VENCIDAS

    const expiredRooms = await prisma.room.findMany({
      where: {
        deletedAt: {
          lte: expirationDate,
        },
        document: {
          deletedAt: null,
        },
      },
      select: {
        id: true,
      },
    })

    for (const room of expiredRooms) {
      try {
        const deleted = await prisma.room.deleteMany({
          where: {
            id: room.id,
            deletedAt: {
              lte: expirationDate,
            },
            document: {
              deletedAt: null,
            },
          },
        })

        results.roomsDeleted += deleted.count

      } catch (error) {
        results.errors++

        console.error(
          'ERROR LIMPIANDO SALA:',
          room.id,
          error
        )

        await logSystemError({
          module: 'TRASH_CRON',
          operation: 'CLEAN_EXPIRED_ROOM',
          message: 'No fue posible eliminar una sala vencida.',
          severity: 'ERROR',
        })
      }
    }

    // ELIMINAR DOCUMENTOS VENCIDOS

    const expiredDocuments =
      await prisma.document.findMany({
        where: {
          deletedAt: {
            lte: expirationDate,
          },
        },
        select: {
          id: true,
          fileUrl: true,
        },
      })

    for (const document of expiredDocuments) {
      try {
        const deleted = await prisma.$transaction(async tx => {
          const result = await tx.document.deleteMany({
            where: {
              id: document.id,
              deletedAt: {
                lte: expirationDate,
              },
            },
          })

          if (result.count === 0) {
            return result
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

          return result
        })

        results.documentsDeleted += deleted.count

      } catch (error) {
        results.errors++

        console.error(
          'ERROR LIMPIANDO DOCUMENTO:',
          document.id,
          error
        )

        await logSystemError({
          module: 'TRASH_CRON',
          operation: 'CLEAN_EXPIRED_DOCUMENT',
          message: 'No fue posible eliminar un documento vencido.',
          severity: 'ERROR',
        })
      }
    }

    // ELIMINAR PDF FÍSICOS

    const pendingFiles = await prisma.pendingFileDeletion.findMany()

    for (const file of pendingFiles) {
      try {
        const match = UUID_PDF.exec(file.fileUrl)

        if (!match) {
          throw new Error('Ruta de PDF no permitida')
        }

        const filePath = path.join(
          process.cwd(),
          'public',
          'uploads',
          match[1]
        )

        try {
          await unlink(filePath)
        } catch (error) {
          const fileError =
            error as NodeJS.ErrnoException

          if (fileError.code !== 'ENOENT') {
            throw error
          }
        }

        await prisma.pendingFileDeletion.delete({
          where: {
            id: file.id,
          },
        })

        results.filesDeleted++

      } catch (error) {
        results.errors++

        console.error(
          'ERROR ELIMINANDO PDF:',
          file.fileUrl,
          error
        )

        await logSystemError({
          module: 'TRASH_CRON',
          operation: 'CLEAN_PHYSICAL_PDF',
          message: 'No fue posible eliminar un archivo PDF pendiente.',
          severity: 'ERROR',
        })

        try {
          await prisma.pendingFileDeletion.update({
            where: {
              id: file.id,
            },
            data: {
              attempts: {
                increment: 1,
              },
              lastError:
                error instanceof Error
                  ? error.message
                  : 'Error desconocido',
            },
          })
        } catch (updateError) {
          console.error(
            'ERROR ACTUALIZANDO ELIMINACIÓN PENDIENTE:',
            updateError
          )

          await logSystemError({
            module: 'TRASH_CRON',
            operation: 'UPDATE_PENDING_FILE',
            message: 'No fue posible actualizar el registro de eliminación pendiente.',
            severity: 'ERROR',
          })
        }
      }
    }
    return Response.json({
      success: results.errors === 0,
      ...results,
    })
  } catch (error) {

    console.error(
      '[TRASH CRON] Error general:',
      error
    )

    await logSystemError({
      module: 'TRASH_CRON',
      operation: 'GENERAL_ERROR',
      message:
        'Error inesperado durante la ejecución de la limpieza automática.',
      severity: 'CRITICAL',
    })

    return Response.json(
      {
        success: false,
        error:
          'No fue posible completar la limpieza automática.',
      },
      {
        status: 500,
      }
    )
  }
}