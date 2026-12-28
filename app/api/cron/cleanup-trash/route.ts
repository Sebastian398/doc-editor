import path from 'path'
import { unlink } from 'fs/promises'

import { prisma } from '@/lib/db'
import { getTrashExpirationDate } from '@/lib/trash'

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

  const expirationDate = getTrashExpirationDate()

  const results = {
    roomsDeleted: 0,
    documentsDeleted: 0,
    filesDeleted: 0,
    errors: 0,
  }

  // =====================================
  // 1. ELIMINAR SALAS VENCIDAS
  // =====================================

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
      link: true,
      deletedAt: true,
    },
  })

  for (const room of expiredRooms) {
    try {
      await prisma.$transaction(async tx => {
        const deleted = await tx.room.deleteMany({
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

        if (deleted.count === 0) return

        await tx.flowRoom.deleteMany({
          where: { link: room.link },
        })

        results.roomsDeleted += deleted.count
      })
    } catch (error) {
      results.errors++
      console.error(
        'ERROR LIMPIANDO SALA:',
        room.id,
        error
      )
    }
  }

  // =====================================
  // 2. ELIMINAR DOCUMENTOS VENCIDOS
  // =====================================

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
        rooms: {
          select: {
            link: true,
          },
        },
      },
    })

  for (const document of expiredDocuments) {
    try {
      await prisma.$transaction(async tx => {
        const deleted = await tx.document.deleteMany({
          where: {
            id: document.id,
            deletedAt: {
              lte: expirationDate,
            },
          },
        })

        if (deleted.count === 0) return

        await tx.pendingFileDeletion.create({
          data: {
            fileUrl: document.fileUrl,
          },
        })

        const links =
          document.rooms.map(room => room.link)

        if (links.length > 0) {
          await tx.flowRoom.deleteMany({
            where: {
              link: {
                in: links,
              },
            },
          })
        }

        results.documentsDeleted += deleted.count
      })
    } catch (error) {
      results.errors++
      console.error(
        'ERROR LIMPIANDO DOCUMENTO:',
        document.id,
        error
      )
    }
  }

  // =====================================
  // 3. ELIMINAR PDF FÍSICOS
  // =====================================

  const pendingFiles =
    await prisma.pendingFileDeletion.findMany()

  for (const file of pendingFiles) {
    try {
      const match = UUID_PDF.exec(file.fileUrl)

      if (!match) {
        throw new Error(
          'Ruta de PDF no permitida'
        )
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
        where: { id: file.id },
      })

      results.filesDeleted++

    } catch (error) {
      results.errors++

      console.error(
        'ERROR ELIMINANDO PDF:',
        file.fileUrl,
        error
      )

      await prisma.pendingFileDeletion.update({
        where: { id: file.id },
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
    }
  }

  return Response.json({
    success: results.errors === 0,
    ...results,
  })
}