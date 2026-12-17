import path from 'path'
import { randomUUID } from 'crypto'
import { mkdir, writeFile, unlink } from 'fs/promises'

import { Prisma } from '@prisma/client'
import { getServerSession } from 'next-auth'

import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { emitDashboardUpdated } from '@/lib/socket-emitter'

export const runtime = 'nodejs'

const MAX_FILE_SIZE = 20 * 1024 * 1024

export async function POST(req: Request) {
  let savedFilePath: string | null = null

  try {
    // =====================================
    // 1. VALIDAR SESIÓN
    // =====================================

    const session =
      await getServerSession(authOptions)

    if (!session?.user?.email) {
      return Response.json(
        {
          error: 'No autorizado',
        },
        {
          status: 401,
        }
      )
    }

    // =====================================
    // 2. IDENTIFICAR USUARIO
    // =====================================

    const user = await prisma.user.findUnique({
      where: {
        email: session.user.email,
      },

      select: {
        id: true,
        active: true,
      },
    })

    if (!user || !user.active) {
      return Response.json(
        {
          error: 'Usuario no disponible',
        },
        {
          status: 403,
        }
      )
    }

    // =====================================
    // 3. RECIBIR ARCHIVO
    // =====================================

    const formData = await req.formData()

    const file = formData.get('file')

    if (!(file instanceof File)) {
      return Response.json(
        {
          error: 'No se recibió un archivo válido.',
        },
        {
          status: 400,
        }
      )
    }

    // =====================================
    // 4. VALIDAR NOMBRE Y TAMAÑO
    // =====================================

    const originalName = file.name.trim()

    if (
      !originalName ||
      !originalName.toLowerCase().endsWith('.pdf')
    ) {
      return Response.json(
        {
          error: 'Solo se permiten archivos PDF.',
        },
        {
          status: 400,
        }
      )
    }

    if (
      file.size === 0 ||
      file.size > MAX_FILE_SIZE
    ) {
      return Response.json(
        {
          error:
            'El archivo debe tener un tamaño máximo de 20 MB.',
        },
        {
          status: 400,
        }
      )
    }

    // =====================================
    // 5. COMPROBAR DUPLICADOS
    // =====================================

    const existingDocument =
      await prisma.document.findFirst({
        where: {
          ownerId: user.id,
          name: originalName,
        },

        select: {
          id: true,
        },
      })

    if (existingDocument) {
      return Response.json(
        {
          error:
            'Este documento ya está cargado en tu cuenta.',
          code: 'DOCUMENT_ALREADY_EXISTS',
        },
        {
          status: 409,
        }
      )
    }

    // =====================================
    // 6. VALIDAR CONTENIDO PDF
    // =====================================

    const bytes = await file.arrayBuffer()

    const buffer = Buffer.from(bytes)

    if (
      buffer.subarray(0, 5).toString() !== '%PDF-'
    ) {
      return Response.json(
        {
          error:
            'El archivo no tiene un formato PDF válido.',
        },
        {
          status: 400,
        }
      )
    }

    // =====================================
    // 7. GENERAR NOMBRE FÍSICO ÚNICO
    // =====================================

    const uniqueName = `${randomUUID()}.pdf`

    const uploadDirectory = path.join(
      process.cwd(),
      'public',
      'uploads'
    )

    await mkdir(uploadDirectory, {
      recursive: true,
    })

    const filePath = path.join(
      uploadDirectory,
      uniqueName
    )

    const fileUrl = `/uploads/${uniqueName}`

    // =====================================
    // 8. GUARDAR PDF FÍSICO
    // =====================================

    await writeFile(filePath, buffer, {
      flag: 'wx',
    })

    savedFilePath = filePath

    // =====================================
    // 9. REGISTRAR DOCUMENTO
    // =====================================

    const document = await prisma.document.create({
      data: {
        name: originalName,
        fileUrl,
        ownerId: user.id,
      },
    })

    // Ya existe el registro en MySQL.
    // No debemos borrar este archivo.
    savedFilePath = null

    // =====================================
    // 10. NOTIFICAR DASHBOARD
    // =====================================

    try {
      emitDashboardUpdated()
    } catch (error) {
      console.error(
        'No fue posible emitir actualización:',
        error
      )
    }

    // =====================================
    // 11. RESPUESTA EXITOSA
    // =====================================

    return Response.json(
      {
        ok: true,
        document: {
          id: document.id,
          name: document.name,
          fileUrl: document.fileUrl,
        },
      },
      {
        status: 201,
      }
    )

  } catch (error) {

    // =====================================
    // 12. LIMPIEZA COMPENSATORIA
    // =====================================

    if (savedFilePath) {
      try {
        await unlink(savedFilePath)
      } catch (cleanupError) {
        console.error(
          'ERROR LIMPIANDO PDF:',
          cleanupError
        )
      }
    }

    // =====================================
    // 13. DUPLICADO POR RESTRICCIÓN ÚNICA
    // =====================================

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return Response.json(
        {
          error:
            'Ya tienes un documento con este nombre.',
          code: 'DOCUMENT_ALREADY_EXISTS',
        },
        {
          status: 409,
        }
      )
    }

    console.error(
      'ERROR CARGANDO DOCUMENTO:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible cargar el documento.',
      },
      {
        status: 500,
      }
    )
  }
}