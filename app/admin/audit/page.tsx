import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    if (session.user.role !== 'ADMIN') {
      return Response.json(
        { error: 'Acceso denegado' },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(req.url)

    const page = Math.max(
      1,
      Number(searchParams.get('page') || 1)
    )

    const limit = 20

    const entity = searchParams.get('entity')
    const action = searchParams.get('action')
    const search = searchParams.get('search')?.trim()

    const where = {
      ...(entity ? { entity } : {}),
      ...(action ? { action } : {}),
      ...(search
        ? {
            OR: [
              {
                user: {
                  is: {
                    name: {
                      contains: search,
                    },
                  },
                },
              },
              {
                user: {
                  is: {
                    email: {
                      contains: search,
                    },
                  },
                },
              },
              {
                entityId: {
                  contains: search,
                },
              },
            ],
          }
        : {}),
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,

        include: {
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },

        orderBy: {
          createdAt: 'desc',
        },

        skip: (page - 1) * limit,
        take: limit,
      }),

      prisma.auditLog.count({
        where,
      }),
    ])

    return Response.json(
      {
        logs,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    )

  } catch (error) {
    console.error(
      'ERROR CONSULTANDO AUDITORÍA:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible consultar la auditoría.',
      },
      { status: 500 }
    )
  }
}