import { prisma } from '@/lib/db'
import { emitDashboardUpdated } from '@/lib/socket-emitter'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { Prisma } from '@prisma/client'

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
