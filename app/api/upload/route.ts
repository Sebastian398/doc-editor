import path from 'path'
import { prisma } from '@/lib/db'
import { randomUUID } from 'crypto'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'
import { writeFile, mkdir } from 'fs/promises'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    
    const session = await getServerSession(authOptions)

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
 
    const user = await prisma.user.findUnique({
      where: {
        email: session.user.email,
      },

      select: {
        id: true,
      },
    })

    if (!user) {
      return Response.json(
        {
          error: 'Usuario no encontrado',
        },
        {
          status: 404,
        }
      )
    }

    // RECIBIR ARCHIVO
    const data = await req.formData()

    const file = data.get('file')
    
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
    
    const existingDocument =
      await prisma.document.findFirst({
        where: {
          ownerId: user.id,
          name: file.name,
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

    // VALIDAR ARCHIVO
    if (
      file.size === 0 ||
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      return Response.json(
        {
          error: 'Debes seleccionar un PDF válido.',
        },
        {
          status: 400,
        }
      )
    }

    // GENERAR NOMBRE ÚNICO
    const uniqueName = `${randomUUID()}.pdf`

    // PREPARAR DIRECTORIO
    const uploadDirectory = path.join(
      process.cwd(),
      'public',
      'uploads'
    )

    await mkdir(uploadDirectory, {
      recursive: true,
    })

    // GUARDAR PDF
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Validación básica del encabezado PDF
    if (
      buffer.subarray(0, 5).toString() !== '%PDF-'
    ) {
      return Response.json(
        {
          error: 'El archivo no tiene un formato PDF válido.',
        },
        {
          status: 400,
        }
      )
    }

    const filePath = path.join(
      uploadDirectory,
      uniqueName
    )

    await writeFile(filePath, buffer, {
      flag: 'wx',
    })

    // DEVOLVER URL

    return Response.json({
      url: `/uploads/${uniqueName}`,
      originalName: file.name,
    })

  } catch (error) {
    console.error('ERROR UPLOAD:', error)

    return Response.json(
      {
        error: 'No fue posible cargar el documento.',
      },
      {
        status: 500,
      }
    )
  }
}