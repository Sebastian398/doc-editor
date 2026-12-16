import { prisma } from '@/lib/db'
import { emitDashboardUpdated } from '@/lib/socket-emitter'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { Prisma } from '@prisma/client'


export async function POST(req: Request) {
  try {

    // =====================================
    // 1. VALIDAR SESIÓN
    // =====================================

    const session =
      await getServerSession(authOptions)

    if (!session?.user?.id) {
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
    // 2. RECIBIR DATOS
    // =====================================

    const body = await req.json()

    const name =
      typeof body.name === 'string'
        ? body.name.trim()
        : ''

    const fileUrl =
      typeof body.fileUrl === 'string'
        ? body.fileUrl
        : ''

    if (!name || !fileUrl) {
      return Response.json(
        {
          error:
            'Nombre y archivo son obligatorios.',
        },
        {
          status: 400,
        }
      )
    }

    // =====================================
    // 3. COMPROBAR DUPLICADOS
    // =====================================

    const existingDocument =
      await prisma.document.findFirst({
        where: {
          ownerId: session.user.id,
          name,
        },

        select: {
          id: true,
        },
      })

    if (existingDocument) {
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

    // =====================================
    // 4. CREAR DOCUMENTO
    // =====================================

    const doc =
      await prisma.document.create({
        data: {
          name,
          fileUrl,
          ownerId: session.user.id,
        },
      })

    // =====================================
    // 5. ACTUALIZAR DASHBOARD
    // =====================================

    emitDashboardUpdated()

    return Response.json(
      doc,
      {
        status: 201,
      }
    )

  } catch (error) {

    // Error de restricción única Prisma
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
      'ERROR CREANDO DOCUMENTO:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible registrar el documento.',
      },
      {
        status: 500,
      }
    )
  }
}

export async function GET() {

  const session =
    await getServerSession(
      authOptions
    )

  if (!session?.user) {

    return Response.json(
      {
        error: 'No autorizado',
      },
      {
        status: 401,
      }
    )
  }

  const docs =
    await prisma.document.findMany({

      where: {

        ownerId:
          session.user.id,
      },

      orderBy: {
        createdAt: 'desc',
      },
    })

  return Response.json(
    docs
  )
}
