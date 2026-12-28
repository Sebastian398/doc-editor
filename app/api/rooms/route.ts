import fs from 'fs'
import path from 'path'
import { prisma } from '@/lib/db'
import { randomUUID } from 'crypto'
import {sha256} from '@/lib/crypto'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'
import { emitDashboardUpdated, emitFlowUpdated, emitRoomUpdated } from '@/lib/socket-emitter'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    // Validar sesión
    const session =
      await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    // Validar rol
    const role = session.user.role

    if (
      role !== 'ADMIN' &&
      role !== 'MANAGER'
    ) {
      return Response.json(
        {
          error:
            'No tienes permisos para crear salas.',
        },
        { status: 403 }
      )
    }

    // Validar documentId
    const body = await req.json()

    const documentId = body?.documentId

    if (
      typeof documentId !== 'string' ||
      !documentId.trim()
    ) {
      return Response.json(
        { error: 'documentId inválido' },
        { status: 400 }
      )
    }

    // Consultar documento
    const document = await prisma.document.findFirst({
      where: {
        id: documentId,
        deletedAt: null,
      },

      select: {
        id: true,
        ownerId: true,
        fileUrl: true,
      },
    })

    if (!document) {
      return Response.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      )
    }

    // Autorizar propietario
    const isAdmin = role === 'ADMIN'

    const isOwner = document.ownerId === session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error: 'No tienes permisos para crear salas de este documento.',
        },
        { status: 403 }
      )
    }

    // Validar ruta del PDF
    const uploadsDirectory = path.resolve(
      process.cwd(),
      'public',
      'uploads'
    )

    const relativePath = document.fileUrl.replace(/^\/+/, '')

    const filePath = path.resolve(
      process.cwd(),
      'public',
      relativePath
    )

    if (
      !filePath.startsWith(
        uploadsDirectory + path.sep
      )
    ) {
      return Response.json(
        { error: 'Ruta de documento inválida' },
        { status: 400 }
      )
    }

    // Leer PDF
    let pdfBuffer: Buffer

    try {
      pdfBuffer = fs.readFileSync(filePath)
    } catch {
      return Response.json(
        {
          error:
            'El archivo PDF no está disponible.',
        },
        { status: 404 }
      )
    }

    // Calcular hash
    const documentHash = sha256(pdfBuffer.toString('base64'))

    // Crear sala
    const room = await prisma.$transaction(async tx => {
      const created = await tx.room.create({
        data: {
          documentId,
          link: randomUUID(),
          documentHash,
        },
      })

      await tx.auditLog.create({
        data: {
          userId: document.ownerId,
          action: 'CREATED',
          entity: 'ROOM',
          entityId: created.id,
        },
      })

      return created
    })

    // Notificar cambios
    emitDashboardUpdated()
    emitRoomUpdated(room.id)
    emitFlowUpdated()

    return Response.json(room, {
      status: 201,
    })

  } catch (error) {
    console.error(
      'ERROR CREANDO SALA:',
      error
    )

    return Response.json(
      {
        error: 'No fue posible crear la sala.',
      },
      { status: 500 }
    )
  }
}