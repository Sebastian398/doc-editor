import path from 'path'
import { unlink } from 'fs/promises'

import { prisma } from '../lib/db'

import {
  getTrashExpirationDate,
} from '../lib/trash'

async function cleanupTrash() {
  const expirationDate = getTrashExpirationDate()

  console.log('Iniciando limpieza de papelera...')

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
    },
  })

  for (const room of expiredRooms) {
    await prisma.$transaction(async tx => {
      await tx.room.delete({
        where: { id: room.id },
      })

      await tx.flowRoom.deleteMany({
        where: { link: room.link },
      })
    })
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
    await prisma.$transaction(async tx => {
      await tx.document.delete({
        where: { id: document.id },
      })

      await tx.pendingFileDeletion.create({
        data: {
          fileUrl: document.fileUrl,
        },
      })

      await tx.flowRoom.deleteMany({
        where: {
          link: {
            in: document.rooms.map(room => room.link),
          },
        },
      })
    })
  }

  // =====================================
  // 3. ELIMINAR PDF FÍSICOS
  // =====================================

  const pendingFiles =
    await prisma.pendingFileDeletion.findMany()

  for (const file of pendingFiles) {
    try {
      const match =
        /^\/uploads\/([0-9a-f-]{36}\.pdf)$/i.exec(
          file.fileUrl
        )

      if (!match) {
        throw new Error('Ruta de archivo inválida')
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

    } catch (error) {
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

  console.log('Limpieza de papelera finalizada.')
}

cleanupTrash()
  .catch(error => {
    console.error('ERROR EN LIMPIEZA:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })