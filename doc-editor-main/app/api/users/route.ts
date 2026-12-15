import { prisma } from '@/lib/db'

import { getServerSession }
from 'next-auth'

import { authOptions }
from '@/lib/auth'

export async function GET() {

  const session =
    await getServerSession(
      authOptions
    )

  if (
    !session?.user ||
    session.user.role !== 'ADMIN'
  ) {
    return Response.json(
      {
        error: 'No autorizado'
      },
      {
        status: 403
      }
    )
  }

  const users =
    await prisma.user.findMany({

      orderBy: {
        createdAt: 'desc',
      },

      select: {

        id: true,

        name: true,

        email: true,

        role: true,
      },
    })

  return Response.json(
    users
  )
}